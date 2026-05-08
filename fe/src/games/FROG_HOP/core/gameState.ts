// ─────────────────────────────────────────────────────────────────────────────
// 게임 상태 초기화 / 입력 처리 / tick 업데이트 / 사망 / 부활.
// 호출자(FrogHopGame.tsx)는 매 프레임 updateTick(state, rng, now)만 부르면 된다.
//
// 라이프사이클:
//   1) initGame(state, rng, perfNow)  ← ready phase 진입 시 호출. row 생성 + 캐릭터 출발점.
//      startedAtPerf는 아직 null이므로 updateTick은 흐름/충돌 처리 skip (정적 미리보기).
//   2) markPlayStart(state, perfNow)   ← play phase 진입 시 호출. startedAtPerf 설정.
//      이후 updateTick이 입력/흐름/충돌/사망/부활 풀 진행.
// ─────────────────────────────────────────────────────────────────────────────

import {
  COLS,
  COMBO_IDLE_RESET_MS,
  COMBO_POPUP_MS,
  INPUT_DEBOUNCE_MS,
  JUMP_DURATION_MS,
  PLAY_MS,
  RESPAWN_DELAY_MS,
  SCORE_FORWARD,
  SCORE_POPUP_MS,
  SCORE_SMALL_LOTUS_BONUS,
  START_COL,
  START_ROW,
  TILE_HIT_RANGE,
  VISIBLE_ROWS,
  comboBonus,
} from "./constants";
import {
  crocCurrentCol,
  generateRow,
  tileCurrentCol,
} from "./mapGenerator";
import { SeededRandom } from "./SeededRandom";
import type { GameState, JumpDir, Row, Tile } from "./types";

const COMBO_COLORS = ["#ffd166", "#ff9f1c", "#ff85a1", "#7be3c7"];

export function createInitialState(): GameState {
  return {
    startedAtPerf: null,
    col: START_COL,
    row: START_ROW,
    driftCol: 0,
    jump: null,
    lastInputAt: 0,
    lastForwardAt: 0,
    dead: false,
    deathAt: null,
    respawnAt: null,
    deathFx: null,
    score: 0,
    bestScore: 0,
    combo: 0,
    highestRow: 0,
    rows: new Map(),
    furthestRow: -1,
    scorePopups: [],
    comboPopups: [],
    popupId: 0,
    shakeUntil: 0,
  };
}

// ready phase에서 호출 — 줄 생성 + 캐릭터 출발점 세팅. startedAtPerf는 null 유지.
// 캐릭터가 출발 stone 위에 서있는 모습이 카운트다운 동안 보여진다.
export function initGame(
  state: GameState,
  rng: SeededRandom,
  perfNow: number,
): void {
  state.startedAtPerf = null;
  state.rows.clear();
  state.furthestRow = -1;
  state.col = START_COL;
  state.row = START_ROW;
  state.score = 0;
  state.bestScore = 0;
  state.combo = 0;
  state.highestRow = 0;
  state.dead = false;
  state.deathAt = null;
  state.respawnAt = null;
  state.deathFx = null;
  state.driftCol = 0;
  state.jump = null;
  ensureRows(state, rng, perfNow);
}

// play phase 진입 시 호출 — 50초 타이머 시작.
export function markPlayStart(state: GameState, perfNow: number): void {
  state.startedAtPerf = perfNow;
  state.lastForwardAt = perfNow;
}

// state.row 기준 위로 VISIBLE_ROWS 만큼 미리, 아래로 VISIBLE_ROWS/2 정도 보관.
// 직전 row의 흐름 방향을 generateRow에 전달해 인접 흐름 줄을 반대 dir로 강제.
function ensureRows(
  state: GameState,
  rng: SeededRandom,
  perfNow: number,
): void {
  const need = state.row + VISIBLE_ROWS;
  while (state.furthestRow < need) {
    const next = state.furthestRow + 1;
    const prev = state.rows.get(next - 1);
    const prevDir =
      prev && prev.flowSpeed > 0 ? (prev.flowDir as 1 | -1) : null;
    const r = generateRow(rng, next, perfNow, state.highestRow, prevDir);
    state.rows.set(next, r);
    state.furthestRow = next;
  }
  const minKeep = state.row - Math.ceil(VISIBLE_ROWS / 2);
  for (const idx of state.rows.keys()) {
    if (idx < minKeep) state.rows.delete(idx);
  }
}

// 입력 → 점프 시작. play phase에서만 호출자가 부른다 (FrogHopGame이 phase 가드).
export function tryJump(
  state: GameState,
  dir: JumpDir,
  perfNow: number,
  rng: SeededRandom,
): void {
  if (state.startedAtPerf == null) return;
  if (state.dead) return;
  if (state.jump) return;
  if (perfNow - state.lastInputAt < INPUT_DEBOUNCE_MS) return;
  state.lastInputAt = perfNow;

  const fromCol = state.col;
  const fromRow = state.row;
  let toCol = fromCol;
  let toRow = fromRow;
  switch (dir) {
    case "FWD":
      toRow = fromRow + 1;
      break;
    case "BACK":
      toRow = fromRow - 1;
      break;
    case "LEFT":
      toCol = fromCol - 1;
      break;
    case "RIGHT":
      toCol = fromCol + 1;
      break;
  }
  if (toRow < 0) return; // 출발점 아래는 의미 없음

  state.jump = {
    fromCol,
    fromRow,
    toCol,
    toRow,
    startMs: perfNow,
    durationMs: JUMP_DURATION_MS,
  };
  state.driftCol = 0;

  if (dir === "FWD") {
    state.combo += 1;
    state.lastForwardAt = perfNow;
  } else {
    state.combo = 0;
  }

  if (toRow > state.highestRow) {
    state.highestRow = toRow;
    ensureRows(state, rng, perfNow);
  }
}

// 매 프레임 호출. startedAtPerf == null (=ready phase)이면 흐름/충돌 등 캐릭터 영향
// 로직을 모두 skip — row 생성·렌더만 진행.
export function updateTick(
  state: GameState,
  rng: SeededRandom,
  perfNow: number,
): void {
  if (state.startedAtPerf == null) return;

  // ── 점프 종료 ───────────────────────────────────────────────────────
  if (state.jump && perfNow >= state.jump.startMs + state.jump.durationMs) {
    const j = state.jump;
    state.col = j.toCol;
    state.row = j.toRow;
    state.jump = null;
    state.driftCol = 0;

    // 전진 점수
    if (j.toRow > j.fromRow) {
      addScore(state, SCORE_FORWARD, j.toCol, j.toRow, "#ffffff");
      const bonus = comboBonus(state.combo);
      if (bonus > 0) {
        addScore(state, bonus, j.toCol, j.toRow, "#ffd166");
        addComboPopup(state, state.combo, perfNow, rng);
      }
    }
    handleSmallLotusBonus(state, perfNow);

    if (checkLandingDeath(state, perfNow)) return;
  }

  // ── 발판 추적 + 흐름 떠밀림 ────────────────────────────────────────
  // 줄에 stone(고정) + lotus(흐름)이 섞여 있을 수 있다.
  // 캐릭터가 stone 위면 drift=0, 흐르는 발판 위면 그 발판과 함께 이동.
  // 발판이 없으면 즉사 (떠밀려 발판을 놓쳤거나 빈자리에 떨어진 경우).
  if (!state.jump && !state.dead) {
    const row = state.rows.get(state.row);
    if (row) {
      const tile = findTileUnderFrog(row, state, perfNow);
      if (!tile) {
        triggerDeath(state, perfNow);
      } else if (tile.kind === "stone" || row.flowSpeed === 0) {
        state.driftCol = 0;
      } else {
        const cur = tileCurrentCol(row, tile, perfNow);
        state.driftCol = cur - state.col;
        const effectiveCol = state.col + state.driftCol;
        if (effectiveCol < 0 || effectiveCol > COLS - 1) {
          triggerDeath(state, perfNow);
        }
      }
    }
  }

  // ── 악어 충돌 (서있는 동안 위로 지나감) ───────────────────────────
  if (!state.jump && !state.dead) {
    const row = state.rows.get(state.row);
    if (row && row.crocs.length > 0) {
      const fx = state.col + state.driftCol;
      for (const c of row.crocs) {
        const ccol = crocCurrentCol(row, c, perfNow);
        if (Math.abs(ccol - fx) < TILE_HIT_RANGE) {
          triggerDeath(state, perfNow);
          break;
        }
      }
    }
  }

  // ── 콤보 idle reset ────────────────────────────────────────────────
  if (
    !state.dead &&
    state.combo > 0 &&
    perfNow - state.lastForwardAt > COMBO_IDLE_RESET_MS
  ) {
    state.combo = 0;
  }

  // ── 부활 ───────────────────────────────────────────────────────────
  if (state.dead && state.respawnAt != null && perfNow >= state.respawnAt) {
    respawn(state, rng, perfNow);
  }

  // ── 베스트 갱신 ────────────────────────────────────────────────────
  if (state.score > state.bestScore) state.bestScore = state.score;

  // ── 팝업 정리 ──────────────────────────────────────────────────────
  state.scorePopups = state.scorePopups.filter(
    (p) => perfNow - p.startMs < p.duration,
  );
  state.comboPopups = state.comboPopups.filter(
    (p) => perfNow - p.startMs < p.duration,
  );
}

// 점프가 도착한 직후 — 도착지 col에 발판/악어/물 충돌 판정.
function checkLandingDeath(state: GameState, perfNow: number): boolean {
  const row = state.rows.get(state.row);
  if (!row) return false;

  if (state.col < 0 || state.col >= COLS) {
    triggerDeath(state, perfNow);
    return true;
  }

  // 도착지 col 근처에 발판이 있어야 안전 (없으면 물 = 즉사).
  const tile = findTileNearCol(row, state.col, perfNow);
  if (!tile) {
    triggerDeath(state, perfNow);
    return true;
  }

  // 도착지 col에 악어가 있으면 즉사 (발판 위든 아니든).
  for (const c of row.crocs) {
    const ccol = crocCurrentCol(row, c, perfNow);
    if (Math.abs(ccol - state.col) < TILE_HIT_RANGE) {
      triggerDeath(state, perfNow);
      return true;
    }
  }
  return false;
}

// col(정수) 근처 TILE_HIT_RANGE 이내 발판 반환.
function findTileNearCol(
  row: Row,
  col: number,
  nowMs: number,
): Tile | null {
  let best: Tile | null = null;
  let bestDist = TILE_HIT_RANGE;
  for (const t of row.tiles) {
    const c = tileCurrentCol(row, t, nowMs);
    const d = Math.abs(c - col);
    if (d < bestDist) {
      bestDist = d;
      best = t;
    }
  }
  return best;
}

// 캐릭터 effective col(state.col + driftCol) 근처 발판.
function findTileUnderFrog(
  row: Row,
  state: GameState,
  nowMs: number,
): Tile | null {
  const fx = state.col + state.driftCol;
  let best: Tile | null = null;
  let bestDist = TILE_HIT_RANGE;
  for (const t of row.tiles) {
    const c = tileCurrentCol(row, t, nowMs);
    const d = Math.abs(c - fx);
    if (d < bestDist) {
      bestDist = d;
      best = t;
    }
  }
  return best;
}

function handleSmallLotusBonus(state: GameState, perfNow: number): void {
  const row = state.rows.get(state.row);
  if (!row) return;
  for (const t of row.tiles) {
    if (t.kind !== "lotusSmall") continue;
    const c = tileCurrentCol(row, t, perfNow);
    if (
      Math.abs(c - state.col) < TILE_HIT_RANGE &&
      !row.smallLotusUsed.has(t.baseCol)
    ) {
      row.smallLotusUsed.add(t.baseCol);
      addScore(state, SCORE_SMALL_LOTUS_BONUS, state.col, state.row, "#7be3c7");
      break;
    }
  }
}

function addScore(
  state: GameState,
  pts: number,
  col: number,
  row: number,
  color: string,
): void {
  state.score += pts;
  state.scorePopups.push({
    id: ++state.popupId,
    text: `+${pts}`,
    col,
    row,
    startMs: performance.now(),
    duration: SCORE_POPUP_MS,
    color,
  });
}

function addComboPopup(
  state: GameState,
  combo: number,
  perfNow: number,
  rng: SeededRandom,
): void {
  state.comboPopups.push({
    id: ++state.popupId,
    text: `Combo x${combo}`,
    startMs: perfNow,
    duration: COMBO_POPUP_MS,
    color: COMBO_COLORS[rng.nextInt(0, COMBO_COLORS.length - 1)],
  });
}

function triggerDeath(state: GameState, perfNow: number): void {
  if (state.dead) return;
  state.dead = true;
  state.deathAt = perfNow;
  state.respawnAt = perfNow + RESPAWN_DELAY_MS;
  state.deathFx = {
    col: state.col + state.driftCol,
    row: state.row,
    startMs: perfNow,
  };
  state.shakeUntil = perfNow + 400;
  state.combo = 0;
  state.score = 0;
  state.highestRow = 0;
  state.jump = null;
}

function respawn(
  state: GameState,
  rng: SeededRandom,
  perfNow: number,
): void {
  state.dead = false;
  state.deathAt = null;
  state.respawnAt = null;
  state.deathFx = null;
  state.col = START_COL;
  state.row = START_ROW;
  state.driftCol = 0;
  state.lastForwardAt = perfNow;
  ensureRows(state, rng, perfNow);
}

export function isPlayElapsed(
  state: GameState,
  perfNow: number,
): boolean {
  if (state.startedAtPerf == null) return false;
  return perfNow - state.startedAtPerf >= PLAY_MS;
}

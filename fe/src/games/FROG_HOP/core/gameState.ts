// ─────────────────────────────────────────────────────────────────────────────
// 게임 상태 초기화 / 입력 처리 / tick 업데이트 / 사망 / 부활.
// 호출자(FrogHopGame.tsx)는 매 프레임 update(state, now)만 부르면 된다.
// ─────────────────────────────────────────────────────────────────────────────

import {
  COLS,
  COMBO_IDLE_RESET_MS,
  INPUT_DEBOUNCE_MS,
  JUMP_DURATION_MS,
  PLAY_MS,
  RESPAWN_DELAY_MS,
  SCORE_FORWARD,
  SCORE_POPUP_MS,
  COMBO_POPUP_MS,
  SCORE_SMALL_LOTUS_BONUS,
  START_COL,
  START_ROW,
  VISIBLE_ROWS,
  comboBonus,
} from "./constants";
import {
  crocCurrentCol,
  generateRow,
  tileCurrentCol,
} from "./mapGenerator";
import { SeededRandom } from "./SeededRandom";
import type {
  GameState,
  JumpDir,
  Row,
} from "./types";

// 콤보 팝업 색상 — 노랑/주황/핑크/민트.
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

// 외부(컴포넌트)에서 호출 — 게임 시작 시각 기록 + 출발 줄 + 미리보기 줄 생성.
export function startGame(
  state: GameState,
  rng: SeededRandom,
  perfNow: number,
): void {
  state.startedAtPerf = perfNow;
  state.lastForwardAt = perfNow;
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
  // 출발 줄 + 미리 N줄 생성.
  ensureRows(state, rng, perfNow);
}

// state.row 기준 위로 VISIBLE_ROWS 만큼 미리, 아래로 VISIBLE_ROWS/2 정도 보관.
function ensureRows(
  state: GameState,
  rng: SeededRandom,
  perfNow: number,
): void {
  const need = state.row + VISIBLE_ROWS;
  while (state.furthestRow < need) {
    const next = state.furthestRow + 1;
    const r = generateRow(rng, next, perfNow, state.highestRow);
    state.rows.set(next, r);
    state.furthestRow = next;
  }
  // 아래로 너무 많이 쌓인 row는 폐기 (메모리 절약).
  const minKeep = state.row - Math.ceil(VISIBLE_ROWS / 2);
  for (const idx of state.rows.keys()) {
    if (idx < minKeep) state.rows.delete(idx);
  }
}

// 입력 → 점프 시작. 게임이 play 중이고, 점프 중이 아니고, 죽지 않은 상태에서만 동작.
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
  // row -1 미만 점프는 무시 (출발점 아래는 의미 없음).
  if (toRow < 0) return;

  state.jump = {
    fromCol,
    fromRow,
    toCol,
    toRow,
    startMs: perfNow,
    durationMs: JUMP_DURATION_MS,
  };
  // 점프 시작 시점에 떠밀린 drift는 누적되지 않도록 0으로 — 점프 도착 시 새 줄에서 다시 시작.
  state.driftCol = 0;

  // 콤보 처리 — 전진만 콤보 유지/증가, 그 외는 0 리셋.
  if (dir === "FWD") {
    state.combo += 1;
    state.lastForwardAt = perfNow;
  } else {
    state.combo = 0;
  }

  // 점프 도착은 update에서 끝났을 때 처리 (착지 충돌 판정 + 점수).
  // ensureRows는 도달 row 갱신될 때만 호출 — 여기선 toRow 기준으로 미리 생성.
  if (toRow > state.highestRow) {
    state.highestRow = toRow;
    ensureRows(state, rng, perfNow);
  }
}

// 매 프레임 호출. perfNow는 performance.now().
// playUntilPerf: 게임 시작(=play 시작) 시각 + PLAY_MS. 현재가 그 이후면 결과 phase로 가야 하므로
// FrogHopGame에서 이를 감지해 onPlayEnd 호출. update는 그 시점에도 부드럽게 진행.
export function updateTick(
  state: GameState,
  rng: SeededRandom,
  perfNow: number,
): void {
  if (state.startedAtPerf == null) return;

  // ── 점프 종료 처리 ─────────────────────────────────────────────────────
  if (state.jump && perfNow >= state.jump.startMs + state.jump.durationMs) {
    const j = state.jump;
    state.col = j.toCol;
    state.row = j.toRow;
    state.jump = null;
    state.driftCol = 0;

    // 점프 도착 시 콤보 idle reset도 갱신 (전진 외 입력은 이미 콤보=0으로 끊김)
    // 점수 계산 — 전진(toRow > fromRow)일 때만 +SCORE_FORWARD + 콤보 보너스.
    if (j.toRow > j.fromRow) {
      addScore(state, SCORE_FORWARD, j.toCol, j.toRow, "#ffffff");
      const bonus = comboBonus(state.combo);
      if (bonus > 0) {
        addScore(state, bonus, j.toCol, j.toRow, "#ffd166");
        addComboPopup(state, state.combo, perfNow, rng);
      }
    }
    // 도착지가 작은 잎이면 +5 보너스.
    handleSmallLotusBonus(state, perfNow);

    // 도착 즉시 충돌 판정.
    if (checkLandingDeath(state, perfNow)) return;
  }

  // ── 흐름에 떠밀림 (서있는 동안만) ───────────────────────────────────────
  // 점프 중이 아니고, 살아있을 때만 흐름 적용.
  if (!state.jump && !state.dead) {
    const row = state.rows.get(state.row);
    if (row && row.flowSpeed !== 0 && row.kind !== "CROC") {
      // 캐릭터가 발판 위에 있는지 확인 → 발판이 없으면 (이 줄은 lotus/mixed인데 캐릭터 col에 발판이 없으면) 즉사.
      // 다만 도착 직후엔 잠깐 frame 단위 오차로 발판 위에 있을 텐데, "현재 캐릭터 col(=state.col + driftCol) 근처에 발판이 있으면" 그 발판의 흐름을 따른다.
      const tile = findTileUnderFrog(row, state, perfNow);
      if (tile) {
        // 발판과 함께 흐름.
        const elapsed = perfNow - row.createdAt;
        // tile의 effective col에 캐릭터를 묶기 — driftCol = tileCurrentCol - state.col(정수)
        const cur = tileCurrentCol(row, tile, perfNow);
        state.driftCol = cur - state.col;
        // 격자 밖으로 떠밀리면 즉사.
        const effectiveCol = state.col + state.driftCol;
        if (effectiveCol < 0 || effectiveCol > COLS - 1) {
          triggerDeath(state, perfNow);
        }
        void elapsed;
      } else {
        // 발판이 없는데 LOTUS/MIXED 줄에 있다 → 즉사 (drift로 발판 놓쳤거나 빈자리에 떨어진 경우).
        triggerDeath(state, perfNow);
      }
    } else {
      state.driftCol = 0;
    }
  }

  // ── 악어 줄에서 살아있으면 — 항상 즉사 (악어 줄엔 발판 없음) ─────────
  if (!state.jump && !state.dead) {
    const row = state.rows.get(state.row);
    if (row && row.kind === "CROC") {
      triggerDeath(state, perfNow);
    }
  }

  // ── 악어 충돌 (다른 줄에서도 캐릭터 위로 악어가 지나가면 즉사) ────────
  if (!state.jump && !state.dead) {
    const row = state.rows.get(state.row);
    if (row && row.crocs.length > 0) {
      const fx = state.col + state.driftCol;
      for (const c of row.crocs) {
        const ccol = crocCurrentCol(row, c, perfNow);
        if (Math.abs(ccol - fx) < 0.6) {
          triggerDeath(state, perfNow);
          break;
        }
      }
    }
  }

  // ── 콤보 idle reset ─────────────────────────────────────────────────
  if (
    !state.dead &&
    state.combo > 0 &&
    perfNow - state.lastForwardAt > COMBO_IDLE_RESET_MS
  ) {
    state.combo = 0;
  }

  // ── 부활 처리 ────────────────────────────────────────────────────────
  if (state.dead && state.respawnAt != null && perfNow >= state.respawnAt) {
    respawn(state, rng, perfNow);
  }

  // ── 점수/베스트 갱신 ────────────────────────────────────────────────
  if (state.score > state.bestScore) state.bestScore = state.score;

  // ── 팝업 정리 ───────────────────────────────────────────────────────
  state.scorePopups = state.scorePopups.filter(
    (p) => perfNow - p.startMs < p.duration,
  );
  state.comboPopups = state.comboPopups.filter(
    (p) => perfNow - p.startMs < p.duration,
  );
}

// 점프가 도착한 직후 — 도착지에 발판/악어/물 충돌 판정.
function checkLandingDeath(state: GameState, perfNow: number): boolean {
  const row = state.rows.get(state.row);
  if (!row) return false;

  // 격자 밖.
  if (state.col < 0 || state.col >= COLS) {
    triggerDeath(state, perfNow);
    return true;
  }

  // 악어 줄: 발판 없음 → 일단 즉사 (악어가 있든 없든 물).
  if (row.kind === "CROC") {
    triggerDeath(state, perfNow);
    return true;
  }

  // 안전 줄: 도착지에 stone이 있어야 살아남음.
  if (row.kind === "SAFE") {
    const ok = row.tiles.some((t) => Math.round(t.baseCol) === state.col);
    if (!ok) {
      triggerDeath(state, perfNow);
      return true;
    }
    return false;
  }

  // LOTUS/MIXED: 도착지 col 근처에 흐르는 발판이 있어야 함.
  const tile = findTileNearCol(row, state.col, perfNow);
  if (!tile) {
    triggerDeath(state, perfNow);
    return true;
  }

  // 도착 직후 악어 충돌 (같은 줄에 악어가 함께 있는 경우는 없지만 방어적).
  for (const c of row.crocs) {
    const ccol = crocCurrentCol(row, c, perfNow);
    if (Math.abs(ccol - state.col) < 0.6) {
      triggerDeath(state, perfNow);
      return true;
    }
  }
  return false;
}

// 캐릭터 col(정수) 근처(0.6 이내)에 발판이 있으면 그 tile 반환.
function findTileNearCol(
  row: Row,
  col: number,
  nowMs: number,
): Row["tiles"][number] | null {
  let best: Row["tiles"][number] | null = null;
  let bestDist = 0.6;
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

// 캐릭터 effective col(state.col + driftCol)에 가장 가까운 tile.
function findTileUnderFrog(
  row: Row,
  state: GameState,
  nowMs: number,
): Row["tiles"][number] | null {
  const fx = state.col + state.driftCol;
  let best: Row["tiles"][number] | null = null;
  let bestDist = 0.6;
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

// 도착지가 작은 잎이면 +5. 한 잎당 1회.
function handleSmallLotusBonus(state: GameState, perfNow: number): void {
  const row = state.rows.get(state.row);
  if (!row) return;
  for (const t of row.tiles) {
    if (t.kind !== "lotusSmall") continue;
    const c = tileCurrentCol(row, t, perfNow);
    if (Math.abs(c - state.col) < 0.6 && !row.smallLotusUsed.has(t.baseCol)) {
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
  // 점수/콤보/위치/도달row 리셋 — 출발점 부활은 respawn에서 적용.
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
  // 출발 줄 + 미리보기 — 새로 부활 시점에 줄을 다시 생성하지 않고 유지(서버 seed 동일성 위해).
  // 다만 row가 작아져서 ensureRows로 보충은 의미 없음 — 이미 충분히 만들어져 있음.
  state.lastForwardAt = perfNow;
  // ensureRows를 호출해 도달 row 기준 미리 만들어둠 (highestRow가 0이라 기존 줄 그대로).
  ensureRows(state, rng, perfNow);
}

// 50초 만료 — 추가 점수 인정 정지 (jump 진행 중이면 그 점프 도착 점수까지만).
// 호출자는 update를 멈추고 결과 phase로 진입하면 됨.
export function isPlayElapsed(
  state: GameState,
  perfNow: number,
): boolean {
  if (state.startedAtPerf == null) return false;
  return perfNow - state.startedAtPerf >= PLAY_MS;
}

// ─────────────────────────────────────────────────────────────────────────────
// 점프 + 자동 카메라 스크롤 모델 (Crossy Road 스타일).
//
// 입력: keydown 1번 = 한 칸 점프 (정수 격자). hold 무시.
// 카메라: 시간에 따라 자동 위로 스크롤. 캐릭터가 카메라 앞쪽으로 가면 cameraRow가 따라감.
// 죽음: 캐릭터 row < cameraRow - DEATH_FALL_BEHIND (화면 밖) / 물 / 악어.
// 발판/물/악어 룰은 기존과 동일 — 점프 도착지 col에 발판 있어야 안전.
// ─────────────────────────────────────────────────────────────────────────────

import {
  CAMERA_FOLLOW_AHEAD,
  CAMERA_SCROLL_SPEED_BASE,
  COLS,
  CROC_HIT_RANGE,
  DEATH_FALL_BEHIND,
  INPUT_DEBOUNCE_MS,
  JUMP_DURATION_MS,
  LOTUS_LAND_DURATION_MS,
  PLAY_MS,
  RESPAWN_DELAY_MS,
  SCORE_PER_ROW,
  START_COL,
  START_ROW,
  TILE_HIT_RANGE,
  VISIBLE_ROWS,
} from "./constants";
import { getDifficulty } from "./difficulty";
import {
  generateRow,
  tileCurrentCol,
  updateCrocs,
  wrapCol,
} from "./mapGenerator";
import { SeededRandom } from "./SeededRandom";
import type { GameState, JumpDir, Tile } from "./types";

export function createInitialState(): GameState {
  return {
    startedAtPerf: null,
    col: START_COL,
    row: START_ROW,
    cameraRow: START_ROW,
    cameraCol: START_COL,
    jump: null,
    facingDir: 1,
    lastInputAt: 0,
    landed: null,
    depletedLotuses: new Set(),
    fadingLotuses: new Map(),
    dead: false,
    deathAt: null,
    respawnAt: null,
    deathFx: null,
    score: 0,
    bestScore: 0,
    highestRow: 0,
    rows: new Map(),
    furthestRow: -1,
    shakeUntil: 0,
    bodyVisibleRatio: 1,
    splashFx: null,
  };
}

// ready phase 진입 시 — 줄 생성, 캐릭터 출발점, 카메라 정지.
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
  state.cameraRow = START_ROW;
  state.cameraCol = START_COL;
  state.jump = null;
  state.landed = null;
  state.depletedLotuses = new Set();
  state.fadingLotuses = new Map();
  state.facingDir = 1;
  state.lastInputAt = 0;
  state.dead = false;
  state.deathAt = null;
  state.respawnAt = null;
  state.deathFx = null;
  state.score = 0;
  state.bestScore = 0;
  state.highestRow = 0;
  state.shakeUntil = 0;
  state.bodyVisibleRatio = 1;
  state.splashFx = null;
  ensureRows(state, rng, perfNow);
  // 출발 stone 위 자동 안전 판정 — 매 frame derived.
  const startRow = state.rows.get(START_ROW);
  if (startRow) {
    const tile = startRow.tiles.find(
      (t) => Math.round(t.baseCol) === START_COL,
    );
    if (tile) {
      state.landed = {
        rowIdx: START_ROW,
        tileBaseCol: tile.baseCol,
        kind: tile.kind,
        landedAtMs: perfNow,
      };
    }
  }
}

export function markPlayStart(state: GameState, perfNow: number): void {
  state.startedAtPerf = perfNow;
}

function ensureRows(
  state: GameState,
  rng: SeededRandom,
  perfNow: number,
): void {
  const need = Math.floor(state.cameraRow) + VISIBLE_ROWS;
  while (state.furthestRow < need) {
    const next = state.furthestRow + 1;
    const prev = state.rows.get(next - 1);
    const prevDir =
      prev && prev.flowSpeed > 0 ? (prev.flowDir as 1 | -1) : null;
    const r = generateRow(rng, next, perfNow, state.highestRow, prevDir);
    state.rows.set(next, r);
    state.furthestRow = next;
  }
  const minKeep = Math.floor(state.cameraRow) - Math.ceil(VISIBLE_ROWS / 2);
  for (const idx of state.rows.keys()) {
    if (idx < minKeep) state.rows.delete(idx);
  }
}

// ── 입력 — keydown 1회 = 한 칸 점프 ─────────────────────────────────────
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

  // lotus 위에서 점프 직전 — 캐릭터 col을 lotus 시각 col(EXACT float)로 snap.
  // (drawFrog가 lotus 시각 col을 따라 그리니, state.col을 그 값으로 맞춰야 fromCol이
  //  시각 위치와 일치. round로 정수 snap하면 그 차이만큼 가시 점프 → 부자연스러움.)
  if (state.landed && state.landed.kind !== "stone") {
    const landedRow = state.rows.get(state.landed.rowIdx);
    const landedTile = landedRow?.tiles.find(
      (t) => Math.abs(t.baseCol - state.landed!.tileBaseCol) < 0.001,
    );
    if (landedRow && landedTile && landedRow.flowSpeed > 0) {
      const tileCol = tileCurrentCol(landedRow, landedTile, perfNow);
      state.col = wrapCol(tileCol);
    }
  }

  const fromCol = state.col;
  const fromRow = state.row;
  // toCol은 grid 정렬 — 시작이 float이어도 도착은 정수에 snap (grid 점프감 유지).
  // 점프 보간이 fromCol(float) → toCol(int) 사이를 메워 시각상 끊김 없이 grid에 안착.
  const baseInt = ((Math.round(fromCol) % COLS) + COLS) % COLS;
  let toCol = baseInt;
  let toRow = fromRow;
  switch (dir) {
    case "FWD":
      toRow = fromRow + 1;
      toCol = baseInt;
      break;
    case "BACK":
      toRow = fromRow - 1;
      toCol = baseInt;
      break;
    case "LEFT":
      toCol = baseInt - 1;
      if (toCol < 0) toCol += COLS;
      state.facingDir = -1;
      break;
    case "RIGHT":
      toCol = baseInt + 1;
      if (toCol >= COLS) toCol -= COLS;
      state.facingDir = 1;
      break;
  }
  if (toRow < 0) return; // 출발점 아래로는 못 감

  state.jump = {
    fromCol,
    fromRow,
    toCol,
    toRow,
    startMs: perfNow,
    durationMs: JUMP_DURATION_MS,
  };

  // 점프 시작과 동시에 발판 떠남 — 도착 시 발판 검사.
  state.landed = null;

  if (toRow > state.highestRow) {
    state.highestRow = toRow;
    state.score = state.highestRow * SCORE_PER_ROW;
    ensureRows(state, rng, perfNow);
  }
}

// ── 매 프레임 ────────────────────────────────────────────────────────────
let _lastTickMs = 0;
export function updateTick(
  state: GameState,
  rng: SeededRandom,
  perfNow: number,
): void {
  if (state.startedAtPerf == null) {
    _lastTickMs = perfNow;
    return;
  }
  const dt = Math.min(64, perfNow - _lastTickMs);
  _lastTickMs = perfNow;

  if (state.dead) {
    if (state.respawnAt != null && perfNow >= state.respawnAt) {
      respawn(state, rng, perfNow);
    }
    return;
  }

  // ── 카메라 자동 스크롤 ─────────────────────────────────────────────
  // cameraRow는 시간에 따라 + 캐릭터 row가 카메라 앞쪽이면 따라가기.
  const diff = getDifficulty(state.highestRow);
  const scrollSpeed = CAMERA_SCROLL_SPEED_BASE * diff.cameraSpeedMult;
  state.cameraRow += scrollSpeed * dt;
  // 캐릭터가 카메라 위로 CAMERA_FOLLOW_AHEAD 이상 가면 그 row까지 즉시 따라감.
  // 점프 중에도 visual row(보간)를 기준 — state.row만 쓰면 점프 끝 frame에서만
  // followTarget이 +1 step으로 점프해 카메라가 row 단위로 뚝뚝 끊겨 보임.
  let visualRow = state.row;
  if (state.jump) {
    const t = Math.min(
      1,
      Math.max(0, (perfNow - state.jump.startMs) / state.jump.durationMs),
    );
    visualRow = state.jump.fromRow + (state.jump.toRow - state.jump.fromRow) * t;
  }
  const followTarget = visualRow - CAMERA_FOLLOW_AHEAD;
  if (followTarget > state.cameraRow) {
    state.cameraRow = followTarget;
  }

  // 카메라 col은 캐릭터 시각 col(visualCol) 따라 lerp.
  // - 점프 중: from→to 보간
  // - 흐름 lotus 위: lotus 시각 col (drawFrog가 같은 col에 그림 — 카메라도 같이 흘러야
  //   lotus 침몰 후 state.col snap에서 카메라 점프 X)
  // - 그 외: state.col
  let visualCol = state.col;
  if (state.jump) {
    const t = Math.min(
      1,
      Math.max(0, (perfNow - state.jump.startMs) / state.jump.durationMs),
    );
    const colDiff = state.jump.toCol - state.jump.fromCol;
    if (Math.abs(colDiff) <= COLS / 2) {
      visualCol = state.jump.fromCol + colDiff * t;
    } else {
      visualCol = state.jump.toCol;
    }
  } else if (state.landed && state.landed.kind !== "stone") {
    const landedRow = state.rows.get(state.landed.rowIdx);
    const landedTile = landedRow?.tiles.find(
      (t) => Math.abs(t.baseCol - state.landed!.tileBaseCol) < 0.001,
    );
    if (landedRow && landedTile) {
      visualCol = tileCurrentCol(landedRow, landedTile, perfNow);
    }
  }
  const camLerp = 0.005;
  let camDelta = visualCol - state.cameraCol;
  while (camDelta > COLS / 2) camDelta -= COLS;
  while (camDelta < -COLS / 2) camDelta += COLS;
  state.cameraCol = wrapCol(
    state.cameraCol + camDelta * Math.min(1, camLerp * dt),
  );

  // 줄 streaming
  ensureRows(state, rng, perfNow);

  // ── 점프 종료 처리 — 도착지 발판 검사 ────────────────────────────
  if (state.jump && perfNow >= state.jump.startMs + state.jump.durationMs) {
    const j = state.jump;
    state.col = j.toCol;
    state.row = j.toRow;
    state.jump = null;
    if (j.toRow > j.fromRow && j.toRow > state.highestRow) {
      state.highestRow = j.toRow;
      state.score = state.highestRow * SCORE_PER_ROW;
    }
    handleLanding(state, perfNow);
  }

  // ── 화면 밖(카메라 뒤)으로 떨어졌는지 — 죽음 ────────────────────────
  if (!state.dead && !state.jump) {
    if (state.row < state.cameraRow - DEATH_FALL_BEHIND) {
      triggerDeath(state, perfNow, "fall");
      return;
    }
  }

  // 발판 위 lotus 흐름 — state.col은 정수 격자 그대로 유지. drawFrog가 tileCurrentCol로
  // 시각 col만 부드럽게 따라가 캐릭터-lotus 같이 흐르는 모습. state.col을 매 frame
  // 변경하면 사용자 시각 위치가 step jump처럼 보여 어색.

  // ── 연꽃 fade tick (한 번 시작되면 끝까지) ─────────────────────────
  // 5초 후 lotus가 가라앉음. 그 위 캐릭터는 물 위 상태(landed=null)로 전환 — 죽지 않음.
  // 그 시점부터 흘러오는 악어와 충돌 가능 (수영 모델과 동일).
  for (const [key, startMs] of state.fadingLotuses) {
    if (perfNow - startMs >= LOTUS_LAND_DURATION_MS) {
      state.depletedLotuses.add(key);
      state.fadingLotuses.delete(key);
      if (
        state.landed &&
        `${state.landed.rowIdx}:${state.landed.tileBaseCol}` === key
      ) {
        // 가라앉기 직전 lotus 시각 col로 state.col snap — landed=null로 전환되면
        // drawFrog가 state.col을 그리니 사용자 시각 위치가 변하지 않음.
        const sinkRow = state.rows.get(state.landed.rowIdx);
        const sinkTile = sinkRow?.tiles.find(
          (t) => Math.abs(t.baseCol - state.landed!.tileBaseCol) < 0.001,
        );
        if (sinkRow && sinkTile) {
          // 정수 round X — lotus 시각 col 그대로 유지해야 frog가 옆 col로 살짝 미끄러지지 않음.
          // landed=null로 전환되면 drawFrog가 state.col을 그리니 사용자 시각 위치 변동 0.
          const sinkCol = tileCurrentCol(sinkRow, sinkTile, perfNow);
          state.col = wrapCol(sinkCol);
        }
        state.landed = null;
      }
    }
  }

  // ── sprite 클리핑 lerp — 점프 중 1.0(전신), 발판 위 1.0(전신), 늪 위 정지 0.7.
  // sprite 이미지 자체에 빈 여백이 있어 0.85 정도는 시각상 변화 X. 0.7로 더 잘라
  // 캐릭터 다리/엉덩이까지 살짝 물에 잠긴 듯한 "찰박" 시각.
  // lerpRate 작게(0.005) — 점프 끝 후 sprite가 천천히 잠기게 → 깜빡 X.
  const targetRatio = state.jump || state.landed ? 1 : 0.7;
  const lerpRate = 0.005;
  const ratioDiff = targetRatio - state.bodyVisibleRatio;
  state.bodyVisibleRatio += ratioDiff * Math.min(1, lerpRate * dt);

  // ── 악어 업데이트 + 충돌 ─────────────────────────────────────────
  const minRow = Math.max(0, Math.floor(state.row) - 4);
  const maxRow = Math.floor(state.cameraRow) + VISIBLE_ROWS;
  for (let r = minRow; r <= maxRow; r++) {
    const row = state.rows.get(r);
    if (row && row.crocs.length > 0) updateCrocs(row, perfNow);
  }

  // 점프 중 X + 살아있음 + 발판 위 X (= 물 위)에서만 같은 row 악어 충돌 검사.
  // 발판(landed) 위면 악어 무시 = 안전.
  if (!state.jump && !state.dead && !state.landed) {
    const row = state.rows.get(state.row);
    if (row && row.crocs.length > 0) {
      for (const c of row.crocs) {
        const dCol = wrapShortest(c.col, state.col);
        if (Math.abs(dCol) < CROC_HIT_RANGE) {
          triggerDeath(state, perfNow, "croc");
          return;
        }
      }
    }
  }

  if (state.score > state.bestScore) state.bestScore = state.score;
}

// 점프 도착 시 발판/악어 검사.
//
// 룰:
//  - 발판 위에 도착 → landed=tile, 악어 무시 (안전)
//  - 발판 없는 col(물 위)에 도착 → landed=null, 죽지 않음 단 그 col에 악어가 있으면 즉사
//  - 매 frame 물 위에 머무는 동안 흘러오는 악어와 충돌하면 즉사 (updateTick에서 처리)
function handleLanding(state: GameState, perfNow: number): void {
  const row = state.rows.get(state.row);
  if (!row) return;

  // 도착 col에 발판 있으면 안전 (depleted lotus 제외).
  let safeTile: Tile | null = null;
  for (const t of row.tiles) {
    if (
      t.kind !== "stone" &&
      state.depletedLotuses.has(`${row.index}:${t.baseCol}`)
    ) {
      continue;
    }
    const c = tileCurrentCol(row, t, perfNow);
    const d = Math.abs(wrapShortest(c, state.col));
    if (d < TILE_HIT_RANGE) {
      safeTile = t;
      break;
    }
  }

  if (safeTile) {
    // 점프 도착 col은 그대로 유지 (정수 격자). lotus 위 시각 부드러움은 drawFrog가
    // tileCurrentCol로 시각 col만 따라가 보정 — state.col 강제 snap은 시각상 갑작스런
    // 순간이동처럼 보임 → 점프 보간이 자연스럽게 끝나도록 snap 제거.
    state.landed = {
      rowIdx: row.index,
      tileBaseCol: safeTile.baseCol,
      kind: safeTile.kind,
      landedAtMs: perfNow,
    };
    state.splashFx = {
      col: state.col,
      row: state.row,
      startMs: perfNow,
    };
    if (safeTile.kind !== "stone") {
      const key = `${row.index}:${safeTile.baseCol}`;
      if (!state.fadingLotuses.has(key)) {
        state.fadingLotuses.set(key, perfNow);
      }
    }
  } else {
    // 발판 없음 = 물 위. 죽지 않음. 단 도착 col에 악어가 있으면 즉사.
    state.landed = null;
    state.splashFx = {
      col: state.col,
      row: state.row,
      startMs: perfNow,
    };
    for (const c of row.crocs) {
      if (Math.abs(wrapShortest(c.col, state.col)) < CROC_HIT_RANGE) {
        triggerDeath(state, perfNow, "croc");
        return;
      }
    }
  }
}

function wrapShortest(a: number, b: number): number {
  let d = b - a;
  while (d > COLS / 2) d -= COLS;
  while (d < -COLS / 2) d += COLS;
  return d;
}

function triggerDeath(
  state: GameState,
  perfNow: number,
  reason: "fall" | "water" | "croc",
): void {
  if (state.dead) return;
  state.dead = true;
  state.deathAt = perfNow;
  state.respawnAt = perfNow + RESPAWN_DELAY_MS;
  state.deathFx = {
    col: state.col,
    row: state.row,
    startMs: perfNow,
    reason,
  };
  state.shakeUntil = perfNow + 400;
  state.jump = null;
  state.landed = null;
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
  state.cameraRow = START_ROW;
  state.cameraCol = START_COL;
  state.facingDir = 1;
  state.lastInputAt = 0;
  state.splashFx = null;
  // 현재 시도 점수/도달 row reset — bestScore는 그대로 유지(누적 결과 점수).
  // 난이도(getDifficulty)는 highestRow 기준이라 reset해야 출발점부터 느린 속도로 다시.
  state.score = 0;
  state.highestRow = 0;
  state.rows.clear();
  state.furthestRow = -1;
  ensureRows(state, rng, perfNow);
  // 출발 stone 자동 착지.
  const startRow = state.rows.get(START_ROW);
  if (startRow) {
    const tile = startRow.tiles.find(
      (t) => Math.round(t.baseCol) === START_COL,
    );
    if (tile) {
      state.landed = {
        rowIdx: START_ROW,
        tileBaseCol: tile.baseCol,
        kind: tile.kind,
        landedAtMs: perfNow,
      };
    }
  }
}

export function isPlayElapsed(
  state: GameState,
  perfNow: number,
): boolean {
  if (state.startedAtPerf == null) return false;
  return perfNow - state.startedAtPerf >= PLAY_MS;
}

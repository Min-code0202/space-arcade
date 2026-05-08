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
import type { GameState, JumpDir, Row, Tile } from "./types";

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
      if (toCol < 0) toCol += COLS;
      state.facingDir = -1;
      break;
    case "RIGHT":
      toCol = fromCol + 1;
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
  const followTarget = state.row - CAMERA_FOLLOW_AHEAD;
  if (followTarget > state.cameraRow) {
    state.cameraRow = followTarget;
  }

  // 카메라 col은 캐릭터 col 따라 lerp.
  const camLerp = 0.005;
  let camDelta = state.col - state.cameraCol;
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

  // ── 발판 위 lotus 흐름 — 캐릭터 col 따라가기 ─────────────────────
  if (!state.jump && state.landed && state.landed.kind !== "stone") {
    const row = state.rows.get(state.landed.rowIdx);
    const tile = row?.tiles.find(
      (t) => Math.abs(t.baseCol - state.landed!.tileBaseCol) < 0.001,
    );
    if (row && tile && row.flowSpeed > 0) {
      const next = wrapCol(tileCurrentCol(row, tile, perfNow));
      state.col = Math.round(next);
      // col이 wrap 또는 흐름으로 격자 끝 넘어가면 추락 처리는 이번 모델에선 X (점프 모델).
    }
  }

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
        state.landed = null;
      }
    }
  }

  // ── sprite 클리핑 lerp — 점프 중에도 전신 보이도록 1.0. 발판 1.0, 늪 위 정지 0.92.
  const targetRatio = state.jump || state.landed ? 1 : 0.92;
  const lerpRate = 0.012;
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
        if (Math.abs(dCol) < TILE_HIT_RANGE) {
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
      if (Math.abs(wrapShortest(c.col, state.col)) < TILE_HIT_RANGE) {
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

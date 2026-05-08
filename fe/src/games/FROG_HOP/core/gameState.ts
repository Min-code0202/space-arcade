// ─────────────────────────────────────────────────────────────────────────────
// 수영 모델 v2 — 모든 방향키 hold 기반.
//
// 입력:
//   - ↑ keydown/keyup  → setUpHeld(true/false)    : row 부드럽게 증가
//   - ↓ keydown/keyup  → setDownHeld(true/false)  : row 부드럽게 감소
//   - ← / → keydown/keyup → setLeftHeld/setRightHeld : col 부드럽게 변화 (wrap)
//
// hold 떼면 row/col 그 자리 정지. 자동 진행 없음.
//
// 안전 판정 (매 프레임 derived):
//   - 캐릭터 row 정수 부근(±0.45)에 발판이 있고 col이 가까우면 발판 위 → 안전 (악어 무시)
//   - 그 외엔 물 위 → 악어와 col/row 거리 < TILE_HIT_RANGE면 즉사
//
// 연꽃 fade (5초):
//   - 같은 lotus에 머무는 시간 추적. 5초 경과 → state.depletedLotuses에 추가
//   - depletedLotuses에 있는 lotus는 안전 판정에서 제외 (= 가라앉음)
// ─────────────────────────────────────────────────────────────────────────────

import {
  COL_MOVE_SPEED,
  COLS,
  LOTUS_LAND_DURATION_MS,
  PLAY_MS,
  RESPAWN_DELAY_MS,
  SCORE_PER_ROW,
  START_COL,
  START_ROW,
  SWIM_SPEED_BASE,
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
import type { GameState, Row, Tile } from "./types";

// 캐릭터 row와 발판 row 사이 안전 판정 거리.
// 발판 sprite는 캐릭터 sprite보다 큰 영역이라(±0.78 row 정도 시각 점유), 사용자 인지에
// "닿으면 착지"가 되도록 0.85로 관대하게.
const SAFE_ROW_RANGE = 0.85;

export function createInitialState(): GameState {
  return {
    startedAtPerf: null,
    col: START_COL,
    row: START_ROW,
    cameraCol: START_COL,
    upHeld: false,
    downHeld: false,
    leftHeld: false,
    rightHeld: false,
    landed: null,
    depletedLotuses: new Set(),
    fadingLotuses: new Map(),
    autoLandBlockedUntil: 0,
    bodyVisibleRatio: 1, // 출발 stone 위
    splashFx: null,
    facingDir: 1,
    swimFrameMs: 0,
    lastInputAt: 0,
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
    lastSwimToggleAt: 0,
  };
}

// ready phase 진입 시.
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
  state.cameraCol = START_COL;
  state.upHeld = false;
  state.downHeld = false;
  state.leftHeld = false;
  state.rightHeld = false;
  state.landed = null;
  state.depletedLotuses = new Set();
  state.fadingLotuses = new Map();
  state.autoLandBlockedUntil = 0;
  state.bodyVisibleRatio = 1;
  state.splashFx = null;
  state.facingDir = 1;
  state.swimFrameMs = 0;
  state.lastInputAt = 0;
  state.dead = false;
  state.deathAt = null;
  state.respawnAt = null;
  state.deathFx = null;
  state.score = 0;
  state.bestScore = 0;
  state.highestRow = 0;
  state.shakeUntil = 0;
  state.lastSwimToggleAt = 0;
  ensureRows(state, rng, perfNow);
}

export function markPlayStart(state: GameState, perfNow: number): void {
  state.startedAtPerf = perfNow;
}

function ensureRows(
  state: GameState,
  rng: SeededRandom,
  perfNow: number,
): void {
  const need = Math.floor(state.row) + VISIBLE_ROWS;
  while (state.furthestRow < need) {
    const next = state.furthestRow + 1;
    const prev = state.rows.get(next - 1);
    const prevDir =
      prev && prev.flowSpeed > 0 ? (prev.flowDir as 1 | -1) : null;
    const r = generateRow(rng, next, perfNow, state.highestRow, prevDir);
    state.rows.set(next, r);
    state.furthestRow = next;
  }
  const minKeep = Math.floor(state.row) - Math.ceil(VISIBLE_ROWS / 2);
  for (const idx of state.rows.keys()) {
    if (idx < minKeep) state.rows.delete(idx);
  }
}

// ── 입력 hold setter ────────────────────────────────────────────────────
// 새 keydown은 자동 착지 차단 즉시 해제 (사용자가 다시 게임 진행 의지 표명).
export function setUpHeld(state: GameState, held: boolean): void {
  state.upHeld = held;
  if (held) state.autoLandBlockedUntil = 0;
}
export function setDownHeld(state: GameState, held: boolean): void {
  state.downHeld = held;
  if (held) state.autoLandBlockedUntil = 0;
}
export function setLeftHeld(state: GameState, held: boolean): void {
  state.leftHeld = held;
  if (held) {
    state.facingDir = -1;
    state.autoLandBlockedUntil = 0;
  }
}
export function setRightHeld(state: GameState, held: boolean): void {
  state.rightHeld = held;
  if (held) {
    state.facingDir = 1;
    state.autoLandBlockedUntil = 0;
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

  // ── 좌/우 col 이동 ────────────────────────────────────────────────
  let dx = 0;
  if (state.leftHeld) dx -= 1;
  if (state.rightHeld) dx += 1;
  if (dx !== 0) {
    state.col = wrapCol(state.col + dx * COL_MOVE_SPEED * dt);
  }

  // ── 앞/뒤 row 이동 ────────────────────────────────────────────────
  let dy = 0;
  if (state.upHeld) dy += 1;
  if (state.downHeld) dy -= 1;

  // 입력이 한 번이라도 감지된 frame이면 lastInputAt 갱신 — 짧은 keypress라도
  // BURST 시간 동안 sprite 시퀀스가 보이도록 drawFrog가 활용.
  if (dx !== 0 || dy !== 0) {
    // 이전 burst가 끝난 뒤 새로 입력 시작이면 sprite 사이클 frame 0(=시퀀스 시작)부터 재생.
    // 매번 같은 점프 자세로 시작해 시각적으로 일관됨 (이전 swimFrameMs 누적 위상으로
    // 시작 frame이 매번 달라 깜빡이는 케이스 방지).
    if (perfNow - state.lastInputAt > 200) {
      state.swimFrameMs = 0;
    }
    state.lastInputAt = perfNow;
  }

  // sprite 위상은 입력 burst 동안만 누적 (입력 떼고 burst 끝나면 자연스럽게 멈춤).
  const burstActive = perfNow - state.lastInputAt < 280;
  if (burstActive) state.swimFrameMs += dt;

  if (dy !== 0) {
    const diff = getDifficulty(state.highestRow);
    const v = SWIM_SPEED_BASE * diff.swimSpeedMult;
    const next = state.row + dy * v * dt;
    state.row = Math.max(START_ROW, next); // 출발점 아래로는 못 감

    // 새 row 도달 — highestRow 갱신
    const flooredRow = Math.floor(state.row);
    if (flooredRow > state.highestRow) {
      state.highestRow = flooredRow;
      state.score = state.highestRow * SCORE_PER_ROW;
      ensureRows(state, rng, perfNow);
    }
  }

  // ── 발판/안전 판정 (매 프레임 derived) ─────────────────────────────
  // 자동 착지: 수영 중(landed=null) + autoLandBlockedUntil 경과 → 발판 도달 시 snap.
  // 같은 발판이면 prevKey === newKey라 landed 유지(timer 리셋 안 함).
  // depleted 직후엔 차단 timer로 옆 lotus 자동 착지 방지 (사용자 keydown 시 해제).
  const safeTile =
    perfNow >= state.autoLandBlockedUntil ? findSafeTile(state, perfNow) : null;
  if (safeTile) {
    const newKey = `${safeTile.rowIdx}:${safeTile.tile.baseCol}`;
    const prevKey = state.landed
      ? `${state.landed.rowIdx}:${state.landed.tileBaseCol}`
      : null;
    if (newKey !== prevKey) {
      // 새 발판 도착 — 어떤 경우든 row/col을 발판에 정확히 snap (한 번에 딱 착지).
      const targetRow = state.rows.get(safeTile.rowIdx);
      const targetTileCol = targetRow
        ? tileCurrentCol(targetRow, safeTile.tile, perfNow)
        : safeTile.tile.baseCol;
      state.row = safeTile.rowIdx;
      state.col = wrapCol(targetTileCol);
      state.landed = {
        rowIdx: safeTile.rowIdx,
        tileBaseCol: safeTile.tile.baseCol,
        kind: safeTile.tile.kind,
        landedAtMs: perfNow,
      };
      // splash 효과 — 수영→착지든, 발판→발판이든 모두 찰박 cue로 "착지" 인지.
      state.splashFx = {
        col: state.col,
        row: safeTile.rowIdx,
        startMs: perfNow,
      };
      if (prevKey === null) {
        // 수영 → 착지 시엔 hold도 강제 해제 (자동 정지).
        state.upHeld = false;
        state.downHeld = false;
      }
    }
    // 발판 위 — lotus면 흐름 따라 캐릭터 col도 같이 이동.
    if (state.landed) {
      const row = state.rows.get(state.landed.rowIdx);
      const tile = row?.tiles.find(
        (t) => Math.abs(t.baseCol - state.landed!.tileBaseCol) < 0.001,
      );
      if (
        row &&
        tile &&
        row.flowSpeed > 0 &&
        (tile.kind === "lotus" || tile.kind === "lotusSmall")
      ) {
        // 사용자가 좌/우 입력 중이 아니면 lotus와 함께 흘러감.
        if (!state.leftHeld && !state.rightHeld) {
          state.col = wrapCol(tileCurrentCol(row, tile, perfNow));
        }
      }
    }
    // 연꽃 fade — 한 번 시작되면 캐릭터가 떠나도 끝까지 진행.
    // fadingLotuses에 등록 (없으면 첫 착지 → 시작). 시간은 캐릭터 머무름과 무관.
    if (state.landed && state.landed.kind !== "stone") {
      if (!state.fadingLotuses.has(newKey)) {
        state.fadingLotuses.set(newKey, perfNow);
      }
    }
  } else {
    state.landed = null;
  }

  // ── 진행 중인 lotus fade tick ───────────────────────────────────
  // 등록된 모든 fading lotus의 시간 체크. 5초 경과 → depleted 등록 + fading에서 제거.
  // 캐릭터가 그 위에 있든 없든 진행.
  for (const [key, startMs] of state.fadingLotuses) {
    if (perfNow - startMs >= LOTUS_LAND_DURATION_MS) {
      state.depletedLotuses.add(key);
      state.fadingLotuses.delete(key);
      // 만약 캐릭터가 그 lotus 위에 있으면 강제 떨어뜨림.
      if (
        state.landed &&
        `${state.landed.rowIdx}:${state.landed.tileBaseCol}` === key
      ) {
        state.landed = null;
        state.autoLandBlockedUntil = perfNow + 1000;
      }
    }
  }
  // ── sprite 클리핑 부드러운 lerp (수영 ↔ 발판 깜빡임 방지) ────────────
  // 늪이라 발가락만 살짝 잠김 — 전신 점프 모션이 보이도록 0.92 (이전엔 0.55라 몸 절반 잠겨 모션 가려짐).
  const targetRatio = state.landed ? 1 : 0.92;
  const lerpRate = 0.012; // ratio 변화 per ms (≈83ms 안에 도달)
  const diff = targetRatio - state.bodyVisibleRatio;
  state.bodyVisibleRatio += diff * Math.min(1, lerpRate * dt);

  // ── 카메라 col lerp ──────────────────────────────────────────────
  // state.col을 천천히 따라간다. lotus drift처럼 작은 자동 col 변화는 lerp가 느려서
  // 카메라가 한 박자 늦게 따라가 사용자가 lotus 흐름 시각 cue를 볼 수 있다.
  // wrap-around 거리(부호 포함)로 가까운 방향으로만 따라감.
  const camLerp = 0.0035; // per ms — 약 285ms 안에 1 col 추적
  let camDelta = state.col - state.cameraCol;
  while (camDelta > COLS / 2) camDelta -= COLS;
  while (camDelta < -COLS / 2) camDelta += COLS;
  state.cameraCol = wrapCol(
    state.cameraCol + camDelta * Math.min(1, camLerp * dt),
  );

  // ── 악어 업데이트 + 충돌 (수영 중일 때만 위협) ─────────────────────
  const minRow = Math.max(0, Math.floor(state.row) - 4);
  const maxRow = Math.floor(state.row) + VISIBLE_ROWS;
  for (let r = minRow; r <= maxRow; r++) {
    const row = state.rows.get(r);
    if (row && row.crocs.length > 0) updateCrocs(row, perfNow);
  }

  if (!state.landed && !state.dead) {
    // 캐릭터 위치 ±1 row 안의 악어 검사
    for (let r = Math.floor(state.row) - 1; r <= Math.floor(state.row) + 1; r++) {
      const row = state.rows.get(r);
      if (!row) continue;
      for (const c of row.crocs) {
        const dCol = wrapShortest(c.col, state.col);
        const dRow = Math.abs(state.row - r);
        if (Math.abs(dCol) < TILE_HIT_RANGE && dRow < TILE_HIT_RANGE) {
          triggerDeath(state, perfNow);
          break;
        }
      }
      if (state.dead) break;
    }
  }

  if (state.score > state.bestScore) state.bestScore = state.score;
}

interface SafeTileRef {
  rowIdx: number;
  tile: Tile;
}

// 캐릭터 위치 ±SAFE_ROW_RANGE 안의 row 발판 중 col이 TILE_HIT_RANGE 이내인 것.
// depleted lotus는 제외.
function findSafeTile(
  state: GameState,
  nowMs: number,
): SafeTileRef | null {
  const candidateRows = [
    Math.floor(state.row),
    Math.ceil(state.row),
  ];
  for (const rIdx of candidateRows) {
    const row = state.rows.get(rIdx);
    if (!row) continue;
    if (Math.abs(state.row - rIdx) > SAFE_ROW_RANGE) continue;
    const tile = bestTileNearCol(state, row, nowMs);
    if (tile) return { rowIdx: rIdx, tile };
  }
  return null;
}

function bestTileNearCol(
  state: GameState,
  row: Row,
  nowMs: number,
): Tile | null {
  let best: Tile | null = null;
  let bestDist = TILE_HIT_RANGE;
  for (const t of row.tiles) {
    if (state.depletedLotuses.has(`${row.index}:${t.baseCol}`)) continue;
    const c = tileCurrentCol(row, t, nowMs);
    const d = Math.abs(wrapShortest(c, state.col));
    if (d < bestDist) {
      bestDist = d;
      best = t;
    }
  }
  return best;
}

function wrapShortest(a: number, b: number): number {
  let d = b - a;
  while (d > COLS / 2) d -= COLS;
  while (d < -COLS / 2) d += COLS;
  return d;
}

function triggerDeath(state: GameState, perfNow: number): void {
  if (state.dead) return;
  state.dead = true;
  state.deathAt = perfNow;
  state.respawnAt = perfNow + RESPAWN_DELAY_MS;
  state.deathFx = {
    col: state.col,
    row: state.row,
    startMs: perfNow,
  };
  state.shakeUntil = perfNow + 400;
  state.upHeld = false;
  state.downHeld = false;
  state.leftHeld = false;
  state.rightHeld = false;
  state.landed = null;
  // bestScore는 유지 — highestRow 룰에 따라 결과 점수 보존.
  // 사망해도 highestRow 자체는 reset 안 함 (=점수 보존). 캐릭터만 출발점에서 다시.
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
  state.cameraCol = START_COL;
  state.facingDir = 1;
  state.swimFrameMs = 0;
  state.lastInputAt = 0;
  state.splashFx = null;
  state.autoLandBlockedUntil = 0;
  // 사망 직전 멀리 갔으면 row 0~N이 폐기됐을 수 있음 → 출발점 주변이 빈 화면.
  state.rows.clear();
  state.furthestRow = -1;
  ensureRows(state, rng, perfNow);
}

export function isPlayElapsed(
  state: GameState,
  perfNow: number,
): boolean {
  if (state.startedAtPerf == null) return false;
  return perfNow - state.startedAtPerf >= PLAY_MS;
}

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
    floatingTexts: [],
    goldenUntil: 0,
    // 시작 직후엔 fly 등장 지연 — lastFlySpawnRow=8 이면 첫 fly 가능 row 가 13+ (MIN_FLY_ROW_GAP=5).
    // suicide farming 방지용 — 시작하자마자 무적 효과 받고 시작 X.
    lastFlySpawnRow: 8,
    lastGoldenRow: -100,
    forceFlySpawnAtRow: null,
    seed: 0,
  };
}

// ready phase 진입 시 — 줄 생성, 캐릭터 출발점, 카메라 정지.
export function initGame(
  state: GameState,
  rng: SeededRandom,
  perfNow: number,
  seed: number,
): void {
  state.seed = seed;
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
  state.floatingTexts = [];
  state.goldenUntil = 0;
  // 시작 직후 fly 등장 지연 — createInitialState와 동일.
  state.lastFlySpawnRow = 8;
  state.lastGoldenRow = -100;
  state.forceFlySpawnAtRow = null;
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
    // 사용자 col snapshot 전달 — 새 row의 악어는 그 col 주변에만 cluster.
    const frogCol = Math.round(state.col);
    const r = generateRow(
      rng,
      next,
      perfNow,
      state.highestRow,
      frogCol,
      state.seed,
      prevDir,
    );
    state.rows.set(next, r);
    state.furthestRow = next;
  }
  const minKeep = Math.floor(state.cameraRow) - Math.ceil(VISIBLE_ROWS / 2);
  for (const idx of state.rows.keys()) {
    if (idx < minKeep) state.rows.delete(idx);
  }
}

// ── fly 인카운터 binding ─────────────────────────────────────────────────
// row 생성 시점이 아닌, 사용자가 그 row에 가까워졌을 때 현재 col 기준 cluster ±5col로
// 가장 가까운 lotusLight에 fly 배치. 사용자가 좌/우로 이동해도 fly가 viewport 안에서 등장.
//
// 우선순위:
//   1) forceFlySpawnAtRow (부활 보너스): window 밖이어도 즉시 binding 시도. golden/gap 게이트 무시.
//   2) 일반 pending: state.row 앞쪽 [+1, +12] window 내 row 중 lotusLight를 발견하면 게이트 검사 후 binding.
//
// 한 row가 binding 안 되면 (cluster 안에 lotusLight 없음 / 게이트 fail) 다음 frame에서 재시도.
const FLY_BIND_CLUSTER_RADIUS = 5;
const FLY_BIND_WINDOW_AHEAD = 12;
const MIN_FLY_ROW_GAP = 5;
// 무적 상태가 끝난 row 부터 8 row가 지나야 다음 fly 등장 — 부스터 체인 방지.
const MIN_GOLDEN_END_GAP = 8;

function findLotusLightNearCol(row: { tiles: { kind: string; baseCol: number }[] }, col: number): number | null {
  let bestCol: number | null = null;
  let bestD = Infinity;
  for (const t of row.tiles) {
    if (t.kind !== "lotusLight") continue;
    let d = Math.abs(t.baseCol - col);
    if (d > COLS / 2) d = COLS - d;
    if (d <= FLY_BIND_CLUSTER_RADIUS && d < bestD) {
      bestCol = t.baseCol;
      bestD = d;
    }
  }
  return bestCol;
}

// 매 frame 전체 row 순회 부담 줄이기 위해 throttle. 사용자 점프 한 번 ~370ms 이므로
// 120ms 간격이면 row 변화에 충분히 빠르게 반응. 무적 중 lastGoldenRow 갱신도 같은 주기로
// 일어나지만 8 row gap 계산에는 영향 무시 가능 (1 frame당 진행 row ≤ 1).
let _lastBindFlyAt = 0;
const FLY_BIND_THROTTLE_MS = 120;

function bindPendingFlies(state: GameState, perfNow: number): void {
  if (perfNow - _lastBindFlyAt < FLY_BIND_THROTTLE_MS) return;
  _lastBindFlyAt = perfNow;

  const golden = perfNow < state.goldenUntil;
  // 무적 중 throttle 주기로 state.row 갱신 → 무적 종료 시점의 row가 거의 정확히 기록됨.
  if (golden) state.lastGoldenRow = state.row;

  // 1) 부활 보너스 — golden/gap 무시. 사용자가 target row를 지나치면 다음 row로 자동 이월.
  if (state.forceFlySpawnAtRow != null) {
    let target = state.forceFlySpawnAtRow;
    // 사용자가 이미 그 row를 넘었으면 다음 row부터 다시 시도.
    if (target <= state.row) target = state.row + 1;
    // 최대 10 row까지만 검색 (사용자가 못 받고 멀리 가는 케이스 cap).
    const MAX_FORCE_SEARCH = 10;
    let placed = false;
    for (let i = 0; i < MAX_FORCE_SEARCH; i++) {
      const idx = target + i;
      const row = state.rows.get(idx);
      if (!row) break;
      if (row.flies.length > 0) {
        // 이미 binding됨 (이 row가 자체적으로 normal bind된 경우) — force 해소.
        placed = true;
        break;
      }
      const col = findLotusLightNearCol(row, state.col);
      if (col == null) continue;
      row.flies.push({ col, eaten: false });
      row.flyPending = false;
      state.lastFlySpawnRow = idx;
      placed = true;
      break;
    }
    if (placed) state.forceFlySpawnAtRow = null;
  }

  // 2) 일반 pending binding.
  const lo = state.row + 1;
  const hi = state.row + FLY_BIND_WINDOW_AHEAD;
  for (const row of state.rows.values()) {
    if (!row.flyPending) continue;
    if (row.index < lo || row.index > hi) continue;
    if (row.flies.length > 0) {
      row.flyPending = false;
      continue;
    }
    if (golden) continue; // 무적 중이면 새 fly 안 나옴
    if (row.index - state.lastFlySpawnRow < MIN_FLY_ROW_GAP) continue;
    // 무적 종료 후 MIN_GOLDEN_END_GAP row 동안엔 새 fly 차단 — 부스터 체인 방지.
    if (row.index - state.lastGoldenRow < MIN_GOLDEN_END_GAP) continue;
    const col = findLotusLightNearCol(row, state.col);
    if (col == null) continue; // 사용자 cluster에 lotusLight 없음 — 다음 frame 재시도
    row.flies.push({ col, eaten: false });
    row.flyPending = false;
    state.lastFlySpawnRow = row.index;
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

  // 진행 중 점프 보호 — 단, 시간이 이미 끝났는데 RAF가 늦어 state.jump가 아직 살아있는
  // 케이스는 즉시 마무리해 입력→다음 점프 사이 ~16ms RAF 딜레이 제거.
  if (state.jump) {
    const elapsed = perfNow - state.jump.startMs;
    if (elapsed < state.jump.durationMs) return; // 진짜 중간이면 입력 무시
    const j = state.jump;
    state.col = j.toCol;
    state.row = j.toRow;
    state.jump = null;
    if (j.toRow > j.fromRow && j.toRow > state.highestRow) {
      state.highestRow = j.toRow;
      state.score = state.highestRow * SCORE_PER_ROW;
      ensureRows(state, rng, perfNow);
    }
    handleLanding(state, perfNow);
    if (state.dead) return;
  }
  state.lastInputAt = perfNow;

  const fromCol = state.col;
  const fromRow = state.row;
  // toCol은 grid 정렬 — 발판이 모두 정적이므로 fromCol은 항상 정수지만, 안전을 위해 round.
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

  // 도착지에 stone(장애물)이 있으면 점프 자체를 차단 — 길건너친구들의 나무처럼.
  const destRow = state.rows.get(toRow);
  if (destRow) {
    const blockedByStone = destRow.tiles.some(
      (t) => t.kind === "stone" && Math.abs(t.baseCol - toCol) < 0.5,
    );
    if (blockedByStone) {
      // facingDir만 갱신해 캐릭터가 그 방향을 본다는 시각 피드백 — 점프는 안 함.
      return;
    }
  }

  // 황금 상태면 점프 속도 2배 (duration 절반).
  const isGolden = perfNow < state.goldenUntil;
  state.jump = {
    fromCol,
    fromRow,
    toCol,
    toRow,
    startMs: perfNow,
    durationMs: isGolden ? JUMP_DURATION_MS / 2 : JUMP_DURATION_MS,
  };

  // 점프 시작과 동시에 발판 떠남 — 도착 시 발판 검사.
  state.landed = null;

  if (toRow > state.highestRow) {
    state.highestRow = toRow;
    state.score = state.highestRow * SCORE_PER_ROW;
    ensureRows(state, rng, perfNow);
    // 착지 시점에 떠오를 +10 텍스트 — 도착지 위치에 등장.
    state.floatingTexts.push({
      kind: "score",
      col: toCol,
      row: toRow,
      startMs: perfNow + JUMP_DURATION_MS,
      value: SCORE_PER_ROW,
    });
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
  // rawDt — 탭이 background로 가있던 시간도 포함. camera scroll/death 체크에 사용해 catch-up.
  const rawDt = perfNow - _lastTickMs;
  // dt — animation/lerp용. 큰 점프 시 끊김 방지 위해 cap.
  const dt = Math.min(64, rawDt);
  _lastTickMs = perfNow;

  if (state.dead) {
    if (state.respawnAt != null && perfNow >= state.respawnAt) {
      respawn(state, rng, perfNow);
    }
    return;
  }

  // ── 카메라 자동 스크롤 ─────────────────────────────────────────────
  // rawDt 사용 — 탭이 백그라운드 동안에도 RAF 멈추지만, 복귀 시 큰 dt가 한 번에 적용되어
  // 그 사이 흘렀어야 할 만큼 카메라가 즉시 앞으로 진행 → frog가 캐멜 뒤로 떨어져 즉사.
  const diff = getDifficulty(state.highestRow);
  const scrollSpeed = CAMERA_SCROLL_SPEED_BASE * diff.cameraSpeedMult;
  state.cameraRow += scrollSpeed * rawDt;
  // 캐릭터가 카메라 위로 CAMERA_FOLLOW_AHEAD 이상 가면 그 row까지 즉시 따라감.
  // 점프 중에도 visual row(보간)를 기준 — state.row만 쓰면 점프 끝 frame에서만
  // followTarget이 +1 step으로 점프해 카메라가 row 단위로 뚝뚝 끊겨 보임.
  let visualRow = state.row;
  if (state.jump) {
    const t = Math.min(
      1,
      Math.max(0, (perfNow - state.jump.startMs) / state.jump.durationMs),
    );
    // smoothstep ease-in-out — drawFrog와 동일 곡선이라 카메라가 캐릭터에 정확히 동기.
    const eased = t * t * (3 - 2 * t);
    visualRow =
      state.jump.fromRow + (state.jump.toRow - state.jump.fromRow) * eased;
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
    const eased = t * t * (3 - 2 * t);
    const colDiff = state.jump.toCol - state.jump.fromCol;
    if (Math.abs(colDiff) <= COLS / 2) {
      visualCol = state.jump.fromCol + colDiff * eased;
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
  // 사용자 근처 row에 fly 인카운터 binding — 매 frame 시도 (idempotent).
  bindPendingFlies(state, perfNow);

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
    if (row && row.crocs.length > 0)
      updateCrocs(row, perfNow, state.depletedLotuses);
  }

  // 점프 중 X + 살아있음 + 발판 위 X + 황금 X (= 물 위 + 무적 아님)에서만 악어 충돌 검사.
  if (
    !state.jump &&
    !state.dead &&
    !state.landed &&
    perfNow >= state.goldenUntil
  ) {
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

  // 만료된 floating text 정리 (perfNow 기준 800ms 지난 것).
  if (state.floatingTexts.length > 0) {
    state.floatingTexts = state.floatingTexts.filter(
      (t) => perfNow - t.startMs < 800,
    );
  }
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

  // 도착 col에 lotus가 있으면 안전 (가라앉은 pink lotus 제외).
  // stone은 점프 자체가 tryJump에서 차단되므로 여기엔 도달 X — 안전 후보에서 제외.
  let safeTile: Tile | null = null;
  for (const t of row.tiles) {
    if (t.kind === "stone") continue;
    if (state.depletedLotuses.has(`${row.index}:${t.baseCol}`)) continue;
    const d = Math.abs(wrapShortest(t.baseCol, state.col));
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
    // pink lotus만 fade 시작. green lotus는 영구 발판.
    if (safeTile.kind === "lotusLight") {
      const key = `${row.index}:${safeTile.baseCol}`;
      if (!state.fadingLotuses.has(key)) {
        state.fadingLotuses.set(key, perfNow);
      }
    }
  } else {
    // 발판 없음 = 물 위. 죽지 않음. 단 도착 col에 악어가 있고 황금 아니면 즉사.
    state.landed = null;
    state.splashFx = {
      col: state.col,
      row: state.row,
      startMs: perfNow,
    };
    if (perfNow >= state.goldenUntil) {
      for (const c of row.crocs) {
        if (Math.abs(wrapShortest(c.col, state.col)) < CROC_HIT_RANGE) {
          triggerDeath(state, perfNow, "croc");
          return;
        }
      }
    }
  }

  // ── 황금파리 픽업 ─────────────────────────────────────────────────────
  // 도착 col이 fly와 겹치고 아직 안 먹혔으면 흡수. 이미 무적 중이면 효과 X (체인 방지).
  for (const fly of row.flies) {
    if (fly.eaten) continue;
    if (Math.abs(wrapShortest(fly.col, state.col)) < TILE_HIT_RANGE) {
      fly.eaten = true;
      if (perfNow >= state.goldenUntil) {
        state.goldenUntil = perfNow + 5000;
        state.floatingTexts.push({
          kind: "golden",
          col: state.col,
          row: state.row,
          startMs: perfNow,
        });
      }
      break;
    }
  }

  // ── 근접! 검출 ────────────────────────────────────────────────────────
  // 같은 row에 악어가 hit range 밖이지만 매우 가까우면 (CROC_HIT_RANGE ~ 1.8) 근접 표시.
  let minCrocDist = Infinity;
  for (const c of row.crocs) {
    const d = Math.abs(wrapShortest(c.col, state.col));
    if (d < minCrocDist) minCrocDist = d;
  }
  const NEAR_MISS_OUTER = 1.1;
  if (minCrocDist >= CROC_HIT_RANGE && minCrocDist < NEAR_MISS_OUTER) {
    state.floatingTexts.push({
      kind: "nearMiss",
      col: state.col,
      row: state.row,
      startMs: perfNow,
    });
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
  // 부활 보너스 fly 적격성 — 죽기 전 15 row 이상 진행했을 때만.
  // suicide farming 방지: 시작 직후 일부러 죽으면 보너스 없음.
  const earnedBonus = state.highestRow >= 15;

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
  state.floatingTexts = [];
  state.goldenUntil = 0;
  // 부활 직후엔 gap 게이트 풀어둠 — 부활 보너스가 정상 게이트와 충돌하지 않도록.
  state.lastFlySpawnRow = -100;
  state.lastGoldenRow = -100;
  // 보너스 자격이 있을 때만 (state.row + 3 = 3)에 강제 binding 예약.
  state.forceFlySpawnAtRow = earnedBonus ? state.row + 3 : null;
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

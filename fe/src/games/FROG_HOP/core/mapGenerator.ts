// ─────────────────────────────────────────────────────────────────────────────
// 줄(row) 생성 — seed 기반.
//
// 새 모델 (수영): 한 줄에 stone(고정) + lotus(흐름) + lotusSmall(흐름) + 악어(흐름) 혼합.
// 악어는 mutable Crocodile 객체로 매 프레임 갱신, 발판과 만나면 dir 반전.
//
// 길이 항상 열려있게:
//  - lotus를 col 0..8 균등 간격으로 배치
//  - 인접 흐름 줄 dir 교차 + ±15% speed jitter (phase 동기화 회피)
//  - 정적 줄에는 stone 3~5개 흩뿌려 우회 보장
// ─────────────────────────────────────────────────────────────────────────────

import {
  COLS,
  SMALL_LOTUS_SPEED_MULT,
  START_COL,
  START_ROW,
  STONE_SPACING_COL,
  TILE_SPACING_COL,
} from "./constants";
import { getDifficulty } from "./difficulty";
import { SeededRandom } from "./SeededRandom";
import type { Crocodile, FlowDir, Row, Tile } from "./types";

// 출발 starter — START_COL에 stone 단 1개. 사용자가 그 위에서 시작, 주변엔 빈 늪.
// row 0,1 둘 다 같은 패턴 — ↑ 점프 시 정확히 대응되는 stone 보장.
function buildSafeStarterRow(_rng: SeededRandom, idx: number, now: number): Row {
  const tiles: Tile[] = [{ kind: "stone", baseCol: START_COL }];
  return {
    index: idx,
    kind: "SAFE",
    flowDir: 1,
    flowSpeed: 0,
    createdAt: now,
    tiles,
    crocs: [],
  };
}

function buildMixedRow(
  rng: SeededRandom,
  idx: number,
  now: number,
  frogRow: number,
  prevDir: FlowDir | null,
): Row {
  const diff = getDifficulty(frogRow);

  const isStatic = rng.next() < 0.2;
  const flowDir: FlowDir = isStatic
    ? 1
    : prevDir != null
      ? ((-prevDir) as FlowDir)
      : rng.nextSign();
  const speedJitter = rng.nextFloat(0.85, 1.15);
  const flowSpeed = isStatic ? 0 : diff.flowSpeed * speedJitter;

  const tiles: Tile[] = [];
  const crocs: Crocodile[] = [];

  // 모든 발판/악어 baseCol은 정수 — 사용자가 col 사이를 부드럽게 이동하면서
  // 발판/악어가 등장하는 정수 col을 피해 갈 수 있도록 (Crossy Road grid 컨셉).
  if (isStatic) {
    // 정적 줄 — stone을 랜덤 col에 흩뿌림 (균등 spacing이 아닌 자연스러운 분포).
    // STONE_SPACING_COL 기반 평균 분포 + ±2 col jitter로 "정갈한 간격" 인상 제거.
    const stoneCount = Math.floor(COLS / STONE_SPACING_COL);
    const offset = rng.nextFloat(0, STONE_SPACING_COL);
    for (let i = 0; i < stoneCount; i++) {
      const baseCol = offset + i * STONE_SPACING_COL;
      const jittered = baseCol + rng.nextFloat(-2, 2);
      const c = Math.round(((jittered % COLS) + COLS) % COLS);
      if (tiles.some((t) => Math.abs(t.baseCol - c) < 1)) continue;
      tiles.push({ kind: "stone", baseCol: c });
    }
  } else {
    // 흐름 줄 — TILE_SPACING_COL 정수 간격으로 lotus 균등 분포 (stone 안 섞음).
    // stone은 흐름 안 받고 baseCol 고정이라 흐르는 lotus와 시간 따라 겹침. 시각 어색해서
    // 흐름 줄엔 lotus만, stone은 정적 줄에서만.
    const lotusCount = Math.floor(COLS / TILE_SPACING_COL);
    const offset = rng.nextInt(0, TILE_SPACING_COL - 1);
    for (let i = 0; i < lotusCount; i++) {
      const c = (offset + i * TILE_SPACING_COL) % COLS;
      tiles.push({ kind: "lotus", baseCol: c });
    }
    // 악어 — diff.crocRatio 확률로 diff.crocSpacingCol 정수 간격 분포.
    // 한 row의 모든 악어는 같은 dir/속도 → 절대 서로 마주치지 않음 (사용자가 사이 틈으로 지나갈 수 있음).
    if (rng.next() < diff.crocRatio) {
      const spacing = diff.crocSpacingCol;
      const crocCount = Math.floor(COLS / spacing);
      const crocOffset = rng.nextInt(0, spacing - 1);
      const crocSpeed = diff.crocSpeed; // jitter 제거 — 모두 같은 속도
      for (let i = 0; i < crocCount; i++) {
        const c = (crocOffset + i * spacing) % COLS;
        crocs.push({
          col: c,
          dir: flowDir,
          speed: crocSpeed,
          lastUpdateMs: now,
          lastBounceMs: 0,
        });
      }
    }
  }

  return {
    index: idx,
    kind: "MIXED",
    flowDir,
    flowSpeed,
    createdAt: now,
    tiles,
    crocs,
  };
}

export function generateRow(
  rng: SeededRandom,
  idx: number,
  now: number,
  frogRow: number,
  prevDir: FlowDir | null = null,
): Row {
  if (idx === START_ROW) return buildSafeStarterRow(rng, idx, now);
  if (idx === START_ROW + 1) return buildSafeStarterRow(rng, idx, now);
  return buildMixedRow(rng, idx, now, frogRow, prevDir);
}

// ── tile 현재 col 계산 ──────────────────────────────────────────────────
// stone은 baseCol 고정, lotus/lotusSmall은 흐름 + wrap.
export const WRAP_RANGE = COLS;

export function wrapCol(c: number): number {
  return ((c % WRAP_RANGE) + WRAP_RANGE) % WRAP_RANGE;
}

export function tileCurrentCol(row: Row, tile: Tile, nowMs: number): number {
  if (tile.kind === "stone" || row.flowSpeed === 0) return tile.baseCol;
  const elapsed = nowMs - row.createdAt;
  const speedMult = tile.kind === "lotusSmall" ? SMALL_LOTUS_SPEED_MULT : 1;
  const raw = tile.baseCol + row.flowDir * row.flowSpeed * speedMult * elapsed;
  return wrapCol(raw);
}

// ── 악어 업데이트 (mutate) ──────────────────────────────────────────────
// 매 프레임 호출. 발판과 만나면 dir 반전. 같은 row의 다른 악어와 너무 가까워도 둘 다 반전.
// dir 반전 직후 BOUNCE_COOLDOWN_MS 동안엔 다시 반전 안 함 — 좁은 곳 끼임 무한 반전 방지.
const BOUNCE_COOLDOWN_MS = 350;
const CROC_GAP = 2.0;

export function updateCrocs(row: Row, nowMs: number): void {
  // 1) 위치 진행 + 발판 충돌
  for (const c of row.crocs) {
    const dt = nowMs - c.lastUpdateMs;
    c.lastUpdateMs = nowMs;
    if (dt <= 0) continue;
    let nextCol = c.col + c.dir * c.speed * dt;
    if (nowMs - c.lastBounceMs >= BOUNCE_COOLDOWN_MS) {
      for (const tile of row.tiles) {
        const tileCol = tileCurrentCol(row, tile, nowMs);
        const d = wrapDelta(nextCol, tileCol);
        if (Math.abs(d) < 1.4) {
          c.dir = (-c.dir) as FlowDir;
          c.lastBounceMs = nowMs;
          nextCol = tileCol + c.dir * 1.5;
          break;
        }
      }
    }
    c.col = wrapCol(nextCol);
  }

  // 2) 악어끼리 충돌 — sprite 폭 이내로 가까워지면 둘 다 dir 반전 + 분리.
  // 둘 다 쿨다운 안이면 skip — 두 악어가 좁은 곳에 끼어 무한 반전하는 케이스 방지.
  for (let i = 0; i < row.crocs.length; i++) {
    for (let j = i + 1; j < row.crocs.length; j++) {
      const a = row.crocs[i];
      const b = row.crocs[j];
      if (
        nowMs - a.lastBounceMs < BOUNCE_COOLDOWN_MS &&
        nowMs - b.lastBounceMs < BOUNCE_COOLDOWN_MS
      ) {
        continue;
      }
      const d = wrapDelta(a.col, b.col);
      const dist = Math.abs(d);
      if (dist < CROC_GAP) {
        a.dir = (-a.dir) as FlowDir;
        b.dir = (-b.dir) as FlowDir;
        a.lastBounceMs = nowMs;
        b.lastBounceMs = nowMs;
        const overlap = (CROC_GAP - dist) / 2 + 0.05;
        const sign = d === 0 ? 1 : Math.sign(d);
        a.col = wrapCol(a.col - sign * overlap);
        b.col = wrapCol(b.col + sign * overlap);
      }
    }
  }
}

// wrap 고려한 두 col 간 가장 가까운 거리(부호 포함). a 기준 b와의 차.
function wrapDelta(a: number, b: number): number {
  let d = b - a;
  while (d > WRAP_RANGE / 2) d -= WRAP_RANGE;
  while (d < -WRAP_RANGE / 2) d += WRAP_RANGE;
  return d;
}

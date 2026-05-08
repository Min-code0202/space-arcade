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
  CROC_SPACING_COL,
  ROW_CLUSTER_PROB,
  ROW_WEIGHTS,
  SMALL_LOTUS_SPEED_MULT,
  START_COL,
  START_ROW,
  STONE_SPACING_COL,
  TILE_SPACING_COL,
} from "./constants";
import { getDifficulty } from "./difficulty";
import { SeededRandom } from "./SeededRandom";
import type { Crocodile, FlowDir, Row, RowKind, Tile } from "./types";

const ALL_KINDS: RowKind[] = ["SAFE", "LOTUS", "CROC", "MIXED"];

function pickRowKind(
  rng: SeededRandom,
  frogRow: number,
  prevKind: RowKind | undefined,
): RowKind {
  if (prevKind && rng.next() < ROW_CLUSTER_PROB) return prevKind;
  const diff = getDifficulty(frogRow);
  const crocPct = Math.round(diff.crocRatio * 100);
  const restTotal = ROW_WEIGHTS.SAFE + ROW_WEIGHTS.LOTUS + ROW_WEIGHTS.MIXED;
  const restRoom = Math.max(0, 100 - crocPct);
  const safeW = (ROW_WEIGHTS.SAFE / restTotal) * restRoom;
  const lotusW = (ROW_WEIGHTS.LOTUS / restTotal) * restRoom;
  const mixedW = (ROW_WEIGHTS.MIXED / restTotal) * restRoom;
  return rng.weightedPick(ALL_KINDS, [safeW, lotusW, crocPct, mixedW]);
}

// 출발 starter — START_COL ±1에 stone + 좌우 spacing마다 stone 흩뿌림.
// COLS가 매우 크니 starter도 spacing 기반으로 풍성하게.
function buildSafeStarterRow(rng: SeededRandom, idx: number, now: number): Row {
  const tiles: Tile[] = [
    { kind: "stone", baseCol: START_COL - 1 },
    { kind: "stone", baseCol: START_COL },
    { kind: "stone", baseCol: START_COL + 1 },
  ];
  const stoneCount = Math.floor(COLS / STONE_SPACING_COL);
  const offset = rng.nextFloat(0, STONE_SPACING_COL);
  for (let i = 0; i < stoneCount; i++) {
    const c = (offset + i * STONE_SPACING_COL) % COLS;
    // 이미 있는 col(±1 차이 이내)이면 스킵.
    if (tiles.some((t) => Math.abs(t.baseCol - c) < 1.5)) continue;
    tiles.push({ kind: "stone", baseCol: c });
  }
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

  const isStatic = rng.next() < 0.1;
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
    // 정적 줄 — STONE_SPACING_COL 간격으로 stone 분포 (휴식 지점).
    const stoneCount = Math.floor(COLS / STONE_SPACING_COL);
    const offset = rng.nextInt(0, STONE_SPACING_COL - 1);
    for (let i = 0; i < stoneCount; i++) {
      const c = (offset + i * STONE_SPACING_COL) % COLS;
      tiles.push({ kind: "stone", baseCol: c });
    }
  } else {
    // 흐름 줄 — TILE_SPACING_COL 정수 간격으로 lotus 균등 분포.
    const lotusCount = Math.floor(COLS / TILE_SPACING_COL);
    const offset = rng.nextInt(0, TILE_SPACING_COL - 1);
    for (let i = 0; i < lotusCount; i++) {
      const c = (offset + i * TILE_SPACING_COL) % COLS;
      tiles.push({ kind: "lotus", baseCol: c });
    }
    // 30% 확률로 흐름 줄에 stone 일부 추가 (안전 거점).
    if (rng.next() < 0.3) {
      const stoneSpacing = STONE_SPACING_COL * 3;
      const stoneCount = Math.floor(COLS / stoneSpacing);
      const stoneOffset = rng.nextInt(0, stoneSpacing - 1);
      for (let i = 0; i < stoneCount; i++) {
        const c = (stoneOffset + i * stoneSpacing) % COLS;
        const dup = tiles.find((t) => Math.abs(t.baseCol - c) < 1);
        if (dup) dup.kind = "stone";
        else tiles.push({ kind: "stone", baseCol: c });
      }
    }
    // 악어 — diff.crocRatio 확률로 CROC_SPACING_COL 정수 간격 분포.
    if (rng.next() < diff.crocRatio) {
      const crocCount = Math.floor(COLS / CROC_SPACING_COL);
      const crocOffset = rng.nextInt(0, CROC_SPACING_COL - 1);
      for (let i = 0; i < crocCount; i++) {
        const c = (crocOffset + i * CROC_SPACING_COL) % COLS;
        crocs.push({
          col: c,
          dir: flowDir,
          speed: diff.crocSpeed * speedJitter,
          lastUpdateMs: now,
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

function pickDistinctCols(
  rng: SeededRandom,
  count: number,
  min: number,
  max: number,
): number[] {
  const pool: number[] = [];
  for (let c = min; c <= max; c++) pool.push(c);
  const result: number[] = [];
  const n = Math.min(count, pool.length);
  for (let i = 0; i < n; i++) {
    const idx = rng.nextInt(0, pool.length - 1);
    result.push(pool[idx]);
    pool.splice(idx, 1);
  }
  return result;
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
export function updateCrocs(row: Row, nowMs: number): void {
  // 1) 위치 진행 + 발판 충돌
  for (const c of row.crocs) {
    const dt = nowMs - c.lastUpdateMs;
    c.lastUpdateMs = nowMs;
    if (dt <= 0) continue;
    let nextCol = c.col + c.dir * c.speed * dt;
    for (const tile of row.tiles) {
      const tileCol = tileCurrentCol(row, tile, nowMs);
      const d = wrapDelta(nextCol, tileCol);
      if (Math.abs(d) < 1.4) {
        c.dir = (-c.dir) as FlowDir;
        nextCol = tileCol + c.dir * 1.5;
        break;
      }
    }
    c.col = wrapCol(nextCol);
  }

  // 2) 악어끼리 충돌 — sprite 폭(약 1.9 col) 이내로 가까워지면 둘 다 dir 반전 + 분리.
  // 마주 보고 다가오는 경우 자연스럽게 서로 멀어짐. 같은 dir이어도 추월 못 하게 함께 반대로.
  const CROC_GAP = 2.0;
  for (let i = 0; i < row.crocs.length; i++) {
    for (let j = i + 1; j < row.crocs.length; j++) {
      const a = row.crocs[i];
      const b = row.crocs[j];
      const d = wrapDelta(a.col, b.col);
      const dist = Math.abs(d);
      if (dist < CROC_GAP) {
        a.dir = (-a.dir) as FlowDir;
        b.dir = (-b.dir) as FlowDir;
        // 분리 — 절반씩 반대로 밀어냄.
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

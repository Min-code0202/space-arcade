// ─────────────────────────────────────────────────────────────────────────────
// 줄(row) 생성 — seed 기반.
//
// 출발점(row=0)은 무조건 SAFE 줄로 고정해 시작 시 즉사 방지.
// 이후 row는 ROW_WEIGHTS + 도달 row 기반 난이도(악어 비율) 보정으로 결정.
// 흐름 dir/속도/발판 위치도 모두 SeededRandom으로 결정 → 동일 seed 시 동일 맵.
//
// row는 streaming — 캐릭터가 위로 갈수록 미리 N줄 만들어두고 화면 밖은 폐기.
// 폐기는 update.ts에서 담당. 여기서는 "다음 row 만들기"만 책임.
// ─────────────────────────────────────────────────────────────────────────────

import { COLS, ROW_WEIGHTS, START_COL, START_ROW } from "./constants";
import { getDifficulty } from "./difficulty";
import { SeededRandom } from "./SeededRandom";
import type { FlowDir, Row, RowKind, Tile } from "./types";

const ALL_KINDS: RowKind[] = ["SAFE", "LOTUS", "CROC", "MIXED"];

// 줄 종류 가중치를 도달 row 기반으로 보정.
// 멀리 갈수록 악어 줄 비율 증가 (DIFFICULTY_TIERS의 crocRatio가 목표).
function pickRowKind(rng: SeededRandom, frogRow: number): RowKind {
  const diff = getDifficulty(frogRow);
  // 기본 가중치에서 CROC만 difficulty.crocRatio*100으로 교체.
  // 나머지는 비율 유지하며 100 - crocPct 안에서 재배분.
  const crocPct = Math.round(diff.crocRatio * 100);
  const restTotal = ROW_WEIGHTS.SAFE + ROW_WEIGHTS.LOTUS + ROW_WEIGHTS.MIXED;
  const restRoom = Math.max(0, 100 - crocPct);
  const safeW = (ROW_WEIGHTS.SAFE / restTotal) * restRoom;
  const lotusW = (ROW_WEIGHTS.LOTUS / restTotal) * restRoom;
  const mixedW = (ROW_WEIGHTS.MIXED / restTotal) * restRoom;
  return rng.weightedPick(ALL_KINDS, [safeW, lotusW, crocPct, mixedW]);
}

// 출발/초입 줄 — 출발점(col=4) 좌/우/위 점프가 모두 안전하도록 col 3,4,5에 stone.
// 시작 직후 운으로 즉사하는 케이스 방지. row=0,1 둘 다 같은 패턴으로 강제.
function buildSafeStarterRow(idx: number, now: number): Row {
  const tiles: Tile[] = [
    { kind: "stone", baseCol: START_COL - 1 },
    { kind: "stone", baseCol: START_COL },
    { kind: "stone", baseCol: START_COL + 1 },
  ];
  return {
    index: idx,
    kind: "SAFE",
    flowDir: 1,
    flowSpeed: 0,
    createdAt: now,
    tiles,
    crocs: [],
    smallLotusUsed: new Set(),
  };
}

function buildSafeRow(rng: SeededRandom, idx: number, now: number): Row {
  // 돌 1~3개. 좌/우에 박혀 흐름 없음.
  const count = rng.nextInt(1, 3);
  const cols = pickDistinctCols(rng, count, 0, COLS - 1);
  const tiles: Tile[] = cols.map((c) => ({ kind: "stone", baseCol: c }));
  return {
    index: idx,
    kind: "SAFE",
    flowDir: 1,
    flowSpeed: 0,
    createdAt: now,
    tiles,
    crocs: [],
    smallLotusUsed: new Set(),
  };
}

function buildLotusRow(
  rng: SeededRandom,
  idx: number,
  now: number,
  frogRow: number,
): Row {
  const diff = getDifficulty(frogRow);
  const dir: FlowDir = rng.nextSign();
  const count = rng.nextInt(2, 3);
  const cols = pickDistinctCols(rng, count, 0, COLS - 1);
  const tiles: Tile[] = cols.map((c) => ({ kind: "lotus", baseCol: c }));
  return {
    index: idx,
    kind: "LOTUS",
    flowDir: dir,
    flowSpeed: diff.flowSpeed,
    createdAt: now,
    tiles,
    crocs: [],
    smallLotusUsed: new Set(),
  };
}

function buildCrocRow(
  rng: SeededRandom,
  idx: number,
  now: number,
  frogRow: number,
): Row {
  const diff = getDifficulty(frogRow);
  const dir: FlowDir = rng.nextSign();
  const count = rng.nextInt(1, 2);
  const cols = pickDistinctCols(rng, count, -2, COLS + 1); // 화면 밖에서도 들어오게
  const crocs = cols.map((c) => ({ baseCol: c }));
  return {
    index: idx,
    kind: "CROC",
    flowDir: dir,
    flowSpeed: diff.crocSpeed,
    createdAt: now,
    tiles: [], // 발판 없음 (전부 물)
    crocs,
    smallLotusUsed: new Set(),
  };
}

function buildMixedRow(
  rng: SeededRandom,
  idx: number,
  now: number,
  frogRow: number,
): Row {
  const diff = getDifficulty(frogRow);
  const dir: FlowDir = rng.nextSign();
  const smallCount = rng.nextInt(1, 2);
  const bigCount = 1;
  const total = smallCount + bigCount;
  const cols = pickDistinctCols(rng, total, 0, COLS - 1);
  const tiles: Tile[] = cols.map((c, i) => ({
    kind: i < smallCount ? "lotusSmall" : "lotus",
    baseCol: c,
  }));
  return {
    index: idx,
    kind: "MIXED",
    flowDir: dir,
    flowSpeed: diff.flowSpeed,
    createdAt: now,
    tiles,
    crocs: [],
    smallLotusUsed: new Set(),
  };
}

// 중복 없는 col 선택. 범위가 좁아 count > 범위면 가능한 만큼만.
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

// 다음 줄 생성 — frogRow는 난이도 보정용.
// row 0,1은 첫 점프(상/좌/우)가 무조건 안전하도록 starter 패턴 강제.
export function generateRow(
  rng: SeededRandom,
  idx: number,
  now: number,
  frogRow: number,
): Row {
  if (idx === START_ROW) return buildSafeStarterRow(idx, now);
  if (idx === START_ROW + 1) return buildSafeStarterRow(idx, now);
  const kind = pickRowKind(rng, frogRow);
  switch (kind) {
    case "SAFE":
      return buildSafeRow(rng, idx, now);
    case "LOTUS":
      return buildLotusRow(rng, idx, now, frogRow);
    case "CROC":
      return buildCrocRow(rng, idx, now, frogRow);
    case "MIXED":
      return buildMixedRow(rng, idx, now, frogRow);
  }
}

// ── tile/croc의 현재 col 계산 (시간 t 기준) ────────────────────────────────
// 흐름 줄에서는 baseCol + flowDir * flowSpeed * elapsed.
// SMALL_LOTUS는 더 빠르게.
//
// wrap-around: 발판/악어가 한쪽 끝(예: col 8)을 넘어가면 반대편 끝에서 다시 등장.
// 그래서 흐름 줄은 시간이 지나도 항상 발판이 화면을 통과한다.
//
// wrap range: -WRAP_PAD .. (COLS - 1 + WRAP_PAD) — 화면 밖에서 들어오는 자연스러운 등장.
// 캐릭터가 lotus 위에 떠밀려 col 0/COLS-1을 넘기면 update.ts에서 즉사 트리거가 먼저
// 잡으므로 wrap이 캐릭터 추적 로직에 영향을 주지 않는다.
import { SMALL_LOTUS_SPEED_MULT } from "./constants";

const WRAP_PAD = 2;
const WRAP_RANGE = COLS + WRAP_PAD * 2; // -2..10 (총 13칸)

function wrapCol(c: number): number {
  // ((c + pad) mod range + range) mod range - pad — 음수도 안전하게 처리.
  const shifted = c + WRAP_PAD;
  const mod = ((shifted % WRAP_RANGE) + WRAP_RANGE) % WRAP_RANGE;
  return mod - WRAP_PAD;
}

export function tileCurrentCol(row: Row, tile: Tile, nowMs: number): number {
  if (row.flowSpeed === 0) return tile.baseCol;
  const elapsed = nowMs - row.createdAt;
  const speedMult = tile.kind === "lotusSmall" ? SMALL_LOTUS_SPEED_MULT : 1;
  const raw = tile.baseCol + row.flowDir * row.flowSpeed * speedMult * elapsed;
  return wrapCol(raw);
}

export function crocCurrentCol(
  row: Row,
  croc: { baseCol: number },
  nowMs: number,
): number {
  if (row.flowSpeed === 0) return croc.baseCol;
  const elapsed = nowMs - row.createdAt;
  const raw = croc.baseCol + row.flowDir * row.flowSpeed * elapsed;
  return wrapCol(raw);
}

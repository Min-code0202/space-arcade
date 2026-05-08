// ─────────────────────────────────────────────────────────────────────────────
// 줄(row) 생성 — seed 기반.
//
// 새 모델: 한 줄에 stone(고정) + lotus(흐름) + lotusSmall(흐름, 보너스) + 악어(흐름)이
//         자유롭게 섞여 등장. Crossy Road와 유사한 풍성한 row.
//
// - stone은 줄 흐름과 무관하게 고정 (tileCurrentCol에서 stone 가드)
// - lotus / lotusSmall / 악어는 줄의 flowDir/flowSpeed 따라 흐름
// - 발판이 없는 빈 col은 물 (즉사)
// - 줄이 정적(flowSpeed=0)이면 휴식 지점 — 가끔 등장
//
// row=0,1은 출발 안전 보장용 starter 줄로 강제.
// 이후 줄 동시 생성 시 흐름 dir/속도는 매 줄 독립 — 클러스터 없음.
// ─────────────────────────────────────────────────────────────────────────────

import { COLS, START_COL, START_ROW } from "./constants";
import { getDifficulty } from "./difficulty";
import { SeededRandom } from "./SeededRandom";
import type { FlowDir, Row, Tile } from "./types";

// ── 출발 starter (row 0,1) ──────────────────────────────────────────────
// 출발점(col=4) 좌/우/위 점프가 모두 안전하도록 col 3,4,5에 stone 보장.
// 양 끝에도 stone을 흩뿌려 시작 화면이 풍성해 보이게.
function buildSafeStarterRow(rng: SeededRandom, idx: number, now: number): Row {
  const tiles: Tile[] = [
    { kind: "stone", baseCol: START_COL - 1 },
    { kind: "stone", baseCol: START_COL },
    { kind: "stone", baseCol: START_COL + 1 },
  ];
  const extras: number[] = [];
  if (rng.next() < 0.7) extras.push(rng.nextInt(0, 1));
  if (rng.next() < 0.7) extras.push(rng.nextInt(COLS - 2, COLS - 1));
  for (const c of extras) {
    if (!tiles.some((t) => t.baseCol === c)) {
      tiles.push({ kind: "stone", baseCol: c });
    }
  }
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

// ── 일반 줄 ────────────────────────────────────────────────────────────
// 매 줄 stone/lotus/lotusSmall/악어를 다양하게 배합.
//
// "길이 항상 열려있게" 보장:
//  - 흐름 줄: lotus를 col 0..8에 균등 간격(spacing = 9/lotusCount)으로 배치.
//    wrap-around로 모든 col이 (spacing / flowSpeed) 주기마다 lotus 통과.
//  - 인접 row와 flowDir 교차 — Crossy Road처럼 한 줄 좌→우, 다음 줄 우→좌.
//    같은 dir/속도로 흐르면 두 row의 lotus 사이 phase가 고정되어 영영 점프할 col이
//    안 오는 케이스가 생긴다. 반대 dir이면 lotus가 서로 다가와 만남 빈도가 빨라짐.
//  - flowSpeed에 미세 jitter — 같은 dir이어도 미묘하게 다른 속도라 phase가 결국 풀림.
//  - 악어 baseCol은 lotus baseCol + spacing/2 → lotus와 phase 절반 차이.
//  - 정적 줄: stone 3~5개를 col 0..8에 흩뿌려 어디로든 우회 가능.
function buildMixedRow(
  rng: SeededRandom,
  idx: number,
  now: number,
  frogRow: number,
  prevDir: FlowDir | null,
): Row {
  const diff = getDifficulty(frogRow);

  // 10% 확률로 정적 줄 (휴식 지점). 그 외엔 흐르는 줄.
  const isStatic = rng.next() < 0.1;
  // 인접 흐름 줄과 반대 방향 강제. prevDir이 null(첫 흐름 줄 또는 직전이 정적)이면 자유.
  const flowDir: FlowDir = isStatic
    ? 1
    : prevDir != null
      ? ((-prevDir) as FlowDir)
      : rng.nextSign();
  // 속도에 ±15% jitter — 같은 dir이어도 phase 동기화 회피.
  const speedJitter = rng.nextFloat(0.85, 1.15);
  const flowSpeed = isStatic ? 0 : diff.flowSpeed * speedJitter;

  const tiles: Tile[] = [];
  const crocs: { baseCol: number }[] = [];

  if (isStatic) {
    // 정적 줄 — stone 3~5개를 흩뿌려 우회 보장. 흐름 없으니 악어 등장 안 함.
    const stoneCount = rng.nextInt(3, 5);
    const stoneCols = pickDistinctCols(rng, stoneCount, 0, COLS - 1);
    for (const c of stoneCols) {
      tiles.push({ kind: "stone", baseCol: c });
    }
    // 가끔 정적 줄에도 작은 잎 보너스 (stone 하나를 lotusSmall로 교체).
    if (rng.next() < 0.25 && tiles.length > 0) {
      tiles[rng.nextInt(0, tiles.length - 1)].kind = "lotusSmall";
    }
  } else {
    // 흐름 줄 — lotus 2~3개 균등 분포.
    const lotusCount = rng.nextInt(2, 3);
    const spacing = COLS / lotusCount;
    const offset = rng.nextFloat(0, spacing);
    for (let i = 0; i < lotusCount; i++) {
      const c = (offset + i * spacing) % COLS;
      tiles.push({ kind: "lotus", baseCol: c });
    }
    // 30% 확률로 lotus 하나 lotusSmall로 교체.
    if (rng.next() < 0.3) {
      tiles[rng.nextInt(0, tiles.length - 1)].kind = "lotusSmall";
    }
    // 30% 확률로 흐름 줄에 stone 1개 추가 — 안전 거점. 흐름 안 받음.
    if (rng.next() < 0.3) {
      const c = rng.nextInt(0, COLS - 1);
      const dup = tiles.find((t) => Math.abs(t.baseCol - c) < 0.5);
      if (dup) dup.kind = "stone";
      else tiles.push({ kind: "stone", baseCol: c });
    }
    // 악어 — diff.crocRatio 확률로 1마리. baseCol은 lotus와 phase 절반 차이.
    if (rng.next() < diff.crocRatio) {
      const lotusBase = tiles[0].baseCol; // 첫 lotus 기준
      const crocBase = (lotusBase + spacing / 2) % COLS;
      crocs.push({ baseCol: crocBase });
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
    smallLotusUsed: new Set(),
  };
}

// 중복 없는 정수 col 선택. count > 범위면 가능한 만큼만.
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

// 다음 줄 생성. row 0,1은 starter 강제, 그 외는 buildMixedRow.
// prevDir: 직전 흐름 줄의 방향. 새 줄이 흐름 줄이면 반대 dir로 강제 (phase 동기화 회피).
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

// ── tile/croc 현재 col 계산 (시간 t 기준) ────────────────────────────────
// stone은 흐름 영향 없음 (한 줄에 흐르는 lotus와 고정 stone이 함께 있으므로 가드).
// lotus/lotusSmall/악어는 줄의 flowDir/flowSpeed 따라 wrap-around로 좌우 이동.
import { SMALL_LOTUS_SPEED_MULT } from "./constants";

const WRAP_PAD = 2;
const WRAP_RANGE = COLS + WRAP_PAD * 2;

function wrapCol(c: number): number {
  const shifted = c + WRAP_PAD;
  const mod = ((shifted % WRAP_RANGE) + WRAP_RANGE) % WRAP_RANGE;
  return mod - WRAP_PAD;
}

export function tileCurrentCol(row: Row, tile: Tile, nowMs: number): number {
  if (tile.kind === "stone" || row.flowSpeed === 0) return tile.baseCol;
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

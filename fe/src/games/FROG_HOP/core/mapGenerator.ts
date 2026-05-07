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
function buildMixedRow(
  rng: SeededRandom,
  idx: number,
  now: number,
  frogRow: number,
): Row {
  const diff = getDifficulty(frogRow);

  // 18% 확률로 정적 줄 (휴식 지점). 그 외엔 흐르는 줄.
  const isStatic = rng.next() < 0.18;
  const flowDir: FlowDir = rng.nextSign();
  const flowSpeed = isStatic ? 0 : diff.flowSpeed;

  const tiles: Tile[] = [];
  const usedCols = new Set<number>();

  // stone(고정 발판) — 정적 줄에선 더 풍성, 흐름 줄에선 적게.
  const stoneCount = isStatic ? rng.nextInt(1, 3) : rng.nextInt(0, 2);
  for (let i = 0; i < stoneCount; i++) {
    const c = rng.nextInt(0, COLS - 1);
    if (usedCols.has(c)) continue;
    usedCols.add(c);
    tiles.push({ kind: "stone", baseCol: c });
  }

  // lotus(흐름 발판) — 줄에 항상 1~3개 보장, 캐릭터 진행에 필수.
  const lotusCount = rng.nextInt(1, 3);
  for (let i = 0; i < lotusCount; i++) {
    const c = rng.nextInt(0, COLS - 1);
    if (usedCols.has(c)) continue;
    usedCols.add(c);
    tiles.push({ kind: "lotus", baseCol: c });
  }

  // 30% 확률로 lotus 중 하나를 lotusSmall(보너스)로 교체.
  if (rng.next() < 0.3) {
    const lotusTiles = tiles.filter((t) => t.kind === "lotus");
    if (lotusTiles.length > 0) {
      const target = lotusTiles[rng.nextInt(0, lotusTiles.length - 1)];
      target.kind = "lotusSmall";
    }
  }

  // 악어 — 난이도별 crocRatio 확률로 1~2마리. 화면 밖에서 들어오는 col도 허용.
  const crocs: { baseCol: number }[] = [];
  if (rng.next() < diff.crocRatio) {
    const crocCount = rng.nextInt(1, 2);
    for (let i = 0; i < crocCount; i++) {
      const c = rng.nextInt(-1, COLS);
      crocs.push({ baseCol: c });
    }
  }

  return {
    index: idx,
    kind: "MIXED", // 단일 모델 — RowKind 분류는 무의미
    flowDir,
    flowSpeed,
    createdAt: now,
    tiles,
    crocs,
    smallLotusUsed: new Set(),
  };
}

// 다음 줄 생성. row 0,1은 starter 강제, 그 외는 buildMixedRow.
export function generateRow(
  rng: SeededRandom,
  idx: number,
  now: number,
  frogRow: number,
): Row {
  if (idx === START_ROW) return buildSafeStarterRow(rng, idx, now);
  if (idx === START_ROW + 1) return buildSafeStarterRow(rng, idx, now);
  return buildMixedRow(rng, idx, now, frogRow);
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

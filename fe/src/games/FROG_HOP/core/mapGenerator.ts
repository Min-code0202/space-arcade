// ─────────────────────────────────────────────────────────────────────────────
// 줄(row) 생성 — seed 기반.
//
// 새 모델 (정적 발판):
//  - 모든 발판은 baseCol 고정 (흐름 X). 사용자 시점에서 절대 좌표 stable.
//  - stone: 못 지나가는 장애물 (착지 X, 점프 시 그쪽으로 가지 못함)
//  - lotusDark: 진한 초록 — 영구 발판, 영원히 안 가라앉음
//  - lotusLight: 기본색(연한) — 착지 시점부터 LOTUS_LAND_DURATION_MS 동안 fade → 가라앉음
//  - 악어: 흐름 (좌/우 한쪽으로 일정 속도) — 유일한 동적 요소
// ─────────────────────────────────────────────────────────────────────────────

import {
  COLS,
  START_COL,
  START_ROW,
  TILE_SPACING_COL,
} from "./constants";
import { getDifficulty } from "./difficulty";
import { SeededRandom } from "./SeededRandom";
import type { Crocodile, Fly, FlowDir, Row, Tile } from "./types";

// 출발 starter — START_COL에 lotusDark 단 1개. 사용자가 그 위에서 시작, 주변엔 빈 늪.
// row 0,1 둘 다 같은 패턴 — ↑ 점프 시 정확히 대응되는 발판 보장.
function buildSafeStarterRow(_rng: SeededRandom, idx: number, now: number): Row {
  const tiles: Tile[] = [{ kind: "lotusDark", baseCol: START_COL }];
  return {
    index: idx,
    kind: "SAFE",
    flowDir: 1,
    flowSpeed: 0,
    createdAt: now,
    tiles,
    crocs: [],
    flies: [],
  };
}

// (seed, rowIdx) 기반 deterministic 해시 → 0..1. fly 출현 결정에 사용해
// 모든 player가 같은 row에서 동일한 fly 출현을 보장 (multiplayer 공정성).
function deterministicHash01(seed: number, rowIdx: number): number {
  let h = (Math.imul(seed >>> 0, 374761393) ^ ((rowIdx + 1) * 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 3266489917) >>> 0;
  return (h >>> 0) / 0xffffffff;
}

// 한 row에 stone(장애물) + lotusDark(영구) + lotusLight(fade) + 악어 혼합.
// 모든 row 동일 구조 — 더 이상 "정적 줄" / "흐름 줄" 구분 없음.
function buildMixedRow(
  rng: SeededRandom,
  idx: number,
  now: number,
  frogRow: number,
  frogCol: number,
  seed: number,
): Row {
  const diff = getDifficulty(frogRow);

  const tiles: Tile[] = [];
  const crocs: Crocodile[] = [];

  // ── 발판 분포 ─────────────────────────────────────────────────────────
  // lotus 정수 간격(9 col) 배치. stone은 두 lotus 사이 중앙(+/- 0.5)에만 두어
  // 모든 발판 페어가 항상 ≥ 4 col 떨어지게 보장 → 악어 bounce가 oscillate 안 됨.
  const lotusCount = Math.floor(COLS / TILE_SPACING_COL);
  const lotusOffset = rng.nextInt(0, TILE_SPACING_COL - 1);
  for (let i = 0; i < lotusCount; i++) {
    const c = (lotusOffset + i * TILE_SPACING_COL) % COLS;
    // light(fade)가 다수 — 잠깐 밟고 빨리 이동해야 해서 난이도 ↑. 60%~85%.
    const fadeRatio = Math.min(0.85, 0.6 + frogRow / 150);
    const kind: Tile["kind"] = rng.next() < fadeRatio ? "lotusLight" : "lotusDark";
    tiles.push({ kind, baseCol: c });
  }

  // stone — lotus 두 개 사이 중앙에 ~55% 확률로 배치.
  for (let i = 0; i < lotusCount; i++) {
    if (rng.next() >= 0.55) continue;
    const midC =
      (lotusOffset + i * TILE_SPACING_COL + TILE_SPACING_COL / 2) % COLS;
    const jittered = midC + rng.nextFloat(-0.5, 0.5);
    const c = Math.round(((jittered % COLS) + COLS) % COLS);
    tiles.push({ kind: "stone", baseCol: c });
  }

  // ── 악어 ──────────────────────────────────────────────────────────────
  // diff.crocRatio 확률로 row에 악어 등장. 같은 row의 모든 악어는 같은 dir/속도 →
  // 서로 마주치지 않음. 발판과 부딪혀 반전하는 로직은 updateCrocs에서 제거 →
  // 좁은 발판 사이에서 끼어 oscillate되는 visual 버그 원천 차단.
  if (rng.next() < diff.crocRatio) {
    const spacing = diff.crocSpacingCol;
    const crocCount = Math.floor(COLS / spacing);
    const crocOffset = rng.nextInt(0, spacing - 1);
    const crocDir: FlowDir = rng.nextSign();

    // 발판 사이 region(=연속된 두 발판 사이 swim space)을 식별해 region당 악어 1마리만 배치.
    // 너무 좁은 region(< MIN_REGION_WIDTH)은 악어가 끼이므로 skip.
    const sortedTileCols = tiles.map((t) => t.baseCol).sort((a, b) => a - b);
    const MIN_REGION_WIDTH = 5; // 악어 sprite 1.7 + 양쪽 tile bounce 1.5*2 + buffer
    const regionFor = (col: number): [number, number] | null => {
      if (sortedTileCols.length === 0) return [0, COLS];
      let nextIdx = sortedTileCols.findIndex((t) => t > col);
      if (nextIdx === -1) {
        // col이 마지막 tile 이후 → 다음 tile은 첫 tile + COLS (wrap)
        return [
          sortedTileCols[sortedTileCols.length - 1],
          sortedTileCols[0] + COLS,
        ];
      }
      if (nextIdx === 0) {
        // col이 첫 tile 이전 → 이전 tile은 마지막 tile - COLS (wrap)
        return [
          sortedTileCols[sortedTileCols.length - 1] - COLS,
          sortedTileCols[0],
        ];
      }
      return [sortedTileCols[nextIdx - 1], sortedTileCols[nextIdx]];
    };
    const occupiedRegions = new Set<string>();

    // 사용자 col 주변 ±CROC_CLUSTER_RADIUS 외부엔 악어 X — viewport(8col)보다 약간 넓게.
    // row 생성 시점 frogCol snapshot 기준이라, 이후 사용자가 col 이동해도 그 row의 악어 위치는 고정.
    const CROC_CLUSTER_RADIUS = 13;

    // 진한(=빠른) 악어 비율 progression — row↑에 따라 tint 분포가 1쪽으로 편중.
    // row 0: exp=1.0 균등(진한=33%). row 50: exp≈0.63 진한≈50%. row 75+: exp=0.45 cap 진한≈62%.
    const tintBias = Math.max(0.45, 1.0 - (frogRow / 75) * 0.55);

    for (let i = 0; i < crocCount; i++) {
      const c = (crocOffset + i * spacing) % COLS;

      // 사용자 주변 cluster 검사 (wrap 고려)
      let dFromFrog = c - frogCol;
      while (dFromFrog > COLS / 2) dFromFrog -= COLS;
      while (dFromFrog < -COLS / 2) dFromFrog += COLS;
      if (Math.abs(dFromFrog) > CROC_CLUSTER_RADIUS) continue;

      // 발판 위 시작 X — 시작 즉시 bounce 발생, 시각상 버그처럼 보임.
      const onTile = tiles.some((t) => {
        let d = Math.abs(t.baseCol - c);
        if (d > COLS / 2) d = COLS - d;
        return d < 2.0;
      });
      if (onTile) continue;

      const region = regionFor(c);
      if (!region) continue;
      const [prevT, nextT] = region;
      if (nextT - prevT < MIN_REGION_WIDTH) continue; // 너무 좁은 region — 악어 끼임 방지
      const key = `${prevT}-${nextT}`;
      if (occupiedRegions.has(key)) continue; // region당 악어 1마리만
      occupiedRegions.add(key);

      // tint 0..1 — 0=옅은(느림), 1=짙은(빠름). 속도 0.65x ~ 2.4x 분산.
      const tint = rng.next() ** tintBias;
      const speedMult = 0.65 + tint * 1.75;
      crocs.push({
        col: c,
        dir: crocDir,
        speed: diff.crocSpeed * speedMult,
        lastUpdateMs: now,
        lastBounceMs: 0,
        tint,
      });
    }
  }

  // ── 황금파리 spawn ────────────────────────────────────────────────────
  // (seed, rowIdx) 해시로 결정 → 모든 player가 같은 row에서 동일하게 등장 (공정성).
  // 18% 확률로 lotusLight(사라지는 연잎)에만 1마리. cluster zone 안에서만.
  const flies: Fly[] = [];
  if (deterministicHash01(seed, idx) < 0.18) {
    const candidates = tiles.filter((t) => {
      if (t.kind !== "lotusLight") return false;
      let d = Math.abs(t.baseCol - frogCol);
      if (d > COLS / 2) d = COLS - d;
      return d <= 13;
    });
    if (candidates.length > 0) {
      const hash2 = deterministicHash01(seed + 1, idx);
      const pickedIdx = Math.floor(hash2 * candidates.length) % candidates.length;
      flies.push({ col: candidates[pickedIdx].baseCol, eaten: false });
    }
  }

  return {
    index: idx,
    kind: "MIXED",
    flowDir: 1,
    flowSpeed: 0, // 발판은 모두 정적 — flow 개념 폐기. (Row 인터페이스 호환 위해 0으로 둠)
    createdAt: now,
    tiles,
    crocs,
    flies,
  };
}

export function generateRow(
  rng: SeededRandom,
  idx: number,
  now: number,
  frogRow: number,
  frogCol: number,
  seed: number,
  _prevDir: FlowDir | null = null,
): Row {
  if (idx === START_ROW) return buildSafeStarterRow(rng, idx, now);
  if (idx === START_ROW + 1) return buildSafeStarterRow(rng, idx, now);
  return buildMixedRow(rng, idx, now, frogRow, frogCol, seed);
}

// ── tile 현재 col 계산 ──────────────────────────────────────────────────
// 모든 발판 정적 — 항상 baseCol 그대로. (호환을 위해 시그니처 유지.)
export const WRAP_RANGE = COLS;

export function wrapCol(c: number): number {
  return ((c % WRAP_RANGE) + WRAP_RANGE) % WRAP_RANGE;
}

export function tileCurrentCol(_row: Row, tile: Tile, _nowMs: number): number {
  return tile.baseCol;
}

// ── 악어 업데이트 (mutate) ──────────────────────────────────────────────
// 매 프레임 호출. stone/lotus 발판과 만나면 dir 반전. 같은 row의 다른 악어와도 마찬가지.
// dir 반전 직후 BOUNCE_COOLDOWN_MS 동안엔 다시 반전 안 함 — 좁은 곳 끼임 무한 반전 방지.
const BOUNCE_COOLDOWN_MS = 350;
// 악어 sprite 폭 1.7 → 두 sprite edge 닿는 center 거리 1.7. CROC_GAP 2.6이면 sprite 사이 ~0.9 col 여유.
const CROC_GAP = 2.6;
// bounce 후 분리 거리 — cooldown 350ms 동안 max 상대 속도(2.4x-0.65x = 1.75x) drift 흡수.
// top tier 0.00175 * 1.75 * 350 ≈ 1.07 col. 3.7로 두면 cooldown 끝 시점에도 CROC_GAP 위.
const CROC_POST_BOUNCE_SEP = 3.7;

export function updateCrocs(
  row: Row,
  nowMs: number,
  depletedLotuses: Set<string>,
): void {
  // 사라진 lotus(depleted)는 발판이 아닌 물 — 악어 bounce 검사에서 제외.
  const isDepleted = (tile: Tile): boolean =>
    tile.kind !== "stone" &&
    depletedLotuses.has(`${row.index}:${tile.baseCol}`);

  // 1) 위치 진행 + 발판 충돌. 모든 발판 ≥ 4 col 떨어져 있어 oscillate 없음.
  for (const c of row.crocs) {
    const dt = nowMs - c.lastUpdateMs;
    c.lastUpdateMs = nowMs;
    if (dt <= 0) continue;
    let nextCol = c.col + c.dir * c.speed * dt;
    if (nowMs - c.lastBounceMs >= BOUNCE_COOLDOWN_MS) {
      for (const tile of row.tiles) {
        if (isDepleted(tile)) continue;
        const d = wrapDelta(nextCol, tile.baseCol);
        if (Math.abs(d) < 1.4) {
          c.dir = (-c.dir) as FlowDir;
          c.lastBounceMs = nowMs;
          nextCol = tile.baseCol + c.dir * 1.5;
          break;
        }
      }
    }
    c.col = wrapCol(nextCol);
  }

  // 2) 악어끼리 충돌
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
        // CROC_POST_BOUNCE_SEP만큼 떨어뜨려 cooldown 중 drift로 다시 겹치는 일 방지.
        const halfDelta = (CROC_POST_BOUNCE_SEP - dist) / 2;
        const sign = d === 0 ? 1 : Math.sign(d);
        a.col = wrapCol(a.col - sign * halfDelta);
        b.col = wrapCol(b.col + sign * halfDelta);

        // push된 위치가 tile bounce zone 안이면 cooldown 즉시 해제 → 다음 프레임에
        // tile bounce가 즉시 fire되어 발판과 겹쳐 보이는 시간 제거.
        for (const tile of row.tiles) {
          if (isDepleted(tile)) continue;
          if (Math.abs(wrapDelta(a.col, tile.baseCol)) < 1.4) {
            a.lastBounceMs = 0;
            break;
          }
        }
        for (const tile of row.tiles) {
          if (isDepleted(tile)) continue;
          if (Math.abs(wrapDelta(b.col, tile.baseCol)) < 1.4) {
            b.lastBounceMs = 0;
            break;
          }
        }
      }
    }
  }
}

function wrapDelta(a: number, b: number): number {
  let d = b - a;
  while (d > WRAP_RANGE / 2) d -= WRAP_RANGE;
  while (d < -WRAP_RANGE / 2) d += WRAP_RANGE;
  return d;
}

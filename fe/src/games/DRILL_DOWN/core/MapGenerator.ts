import { SeededRandom } from "./SeededRandom";
import {
  BLOCK_WEIGHTS_BY_TIER,
  DEPTH_TIERS,
  GRID_WIDTH,
  SAND_CHUNK_HEIGHT,
  SAND_CHUNK_PROB_BY_TIER,
  SAND_CHUNK_WIDTH,
  SOFT_PATH_HALF_WIDTH,
  SOFT_PATH_WEIGHTS,
} from "./constants";
import type { BlockType, Cell } from "./types";

/**
 * 시드 기반 맵 생성기.
 *
 * 무한 깊이 지원을 위해 한 행씩 lazy 생성. (seed, depth) → 항상 같은 row(결정성).
 *
 * 두 단계 합성:
 *  1. 기본 분포 — tier별 BLOCK_WEIGHTS_BY_TIER 가중치 샘플링.
 *  2. 구조 오버레이 — 깊이 60m+부터 HARD 띠를 가로로 가끔 배치하여 우회 강제,
 *     띠 바로 위 행에는 BOMB 힌트를 gap 인접 칸에 두어 활용 동선 유도.
 *
 * HARD 띠 검사는 (seed, depth) 단독 계산이라 다른 행과 독립.
 * generateRow에서 depth-1 / depth / depth+1을 cross-check해 띠 위 BOMB 배치만 추가.
 */

/** HARD 띠가 출현 가능한 최소 깊이. surface 단계는 띠 없이 부드럽게. */
const MIN_HARD_BAND_DEPTH = 60;

/** 각 행이 HARD 띠일 기본 확률. 너무 잦으면 답답해짐. */
const HARD_BAND_BASE_PROB = 0.025;

/** 띠 간 최소 간격(행). 이 범위 내 다른 띠가 이미 있으면 현 행은 띠가 아님. */
const BAND_MIN_GAP_ROWS = 6;

interface HardBand {
  gapCols: number[];
}

export class MapGenerator {
  private readonly seed: number;

  constructor(seed: number) {
    this.seed = seed;
  }

  generateRow(depth: number): Cell[] {
    const rng = new SeededRandom(this.seed ^ (depth * 0x9e3779b1));
    const tier = this.tierForDepth(depth);
    const weights = BLOCK_WEIGHTS_BY_TIER[tier];

    const row: Cell[] = [];
    for (let col = 0; col < GRID_WIDTH; col++) {
      const type = rng.pickWeighted<BlockType>(weights);
      row.push({ type, tapCount: 0 });
    }

    // SAND 청크 오버레이 — 가로 SAND_CHUNK_WIDTH × 세로 SAND_CHUNK_HEIGHT 블록 단위로
    // 결정적 해시에 따라 SAND 패치를 깔아 큰 덩어리를 형성. BEDROCK/BOMB/MAGMA는 보존.
    for (let c = 0; c < GRID_WIDTH; c++) {
      if (this.isSandChunkCell(c, depth)) {
        const t = row[c].type;
        if (t !== "BEDROCK" && t !== "BOMB" && t !== "MAGMA") {
          row[c] = { type: "SAND", tapCount: 0 };
        }
      }
    }

    // Soft Path 오버레이 — 메안더링하는 "쉬운 길". 내부는 DIRT/SAND/ROCK만.
    // 다른 블록(MINERAL, HARD, BOMB, MAGMA, BEDROCK)은 모두 길 밖에만 나옴 → 전략 선택.
    const softCenter = this.softPathCenter(depth);
    const softRng = new SeededRandom(this.seed ^ (depth * 0xc0ffee));
    for (let c = 0; c < GRID_WIDTH; c++) {
      if (Math.abs(c - softCenter) < SOFT_PATH_HALF_WIDTH) {
        row[c] = { type: pickSoftPathBlock(softRng.next()), tapCount: 0 };
      }
    }

    // 이 행 자체가 HARD 띠면 띠 패턴으로 덮어씀 — 단, soft path 안은 DIRT로 유지(길 보호).
    const band = this.detectHardBand(depth);
    if (band) {
      return this.buildBandRowWithSoftPath(band, softCenter);
    }

    // 한 칸 아래가 띠면, 이 행 gap 위쪽에 BOMB 1개를 배치.
    // 단, BOMB은 soft path 밖에만 둬서 길 안에는 폭탄이 안 나오게.
    const bandBelow = this.detectHardBand(depth + 1);
    if (bandBelow && bandBelow.gapCols.length > 0) {
      const gapIdx = rng.nextInt(bandBelow.gapCols.length);
      const gapCol = bandBelow.gapCols[gapIdx];
      const dir = rng.next() < 0.5 ? -1 : 1;
      const bombCol = clamp(gapCol + dir, 0, GRID_WIDTH - 1);
      const finalCol =
        bombCol === gapCol ? clamp(gapCol - dir, 0, GRID_WIDTH - 1) : bombCol;
      if (Math.abs(finalCol - softCenter) >= SOFT_PATH_HALF_WIDTH) {
        row[finalCol] = { type: "BOMB", tapCount: 0 };
      }
    }

    return row;
  }

  private buildBandRowWithSoftPath(band: HardBand, softCenter: number): Cell[] {
    const gapSet = new Set(band.gapCols);
    const out: Cell[] = [];
    for (let c = 0; c < GRID_WIDTH; c++) {
      if (Math.abs(c - softCenter) < SOFT_PATH_HALF_WIDTH) {
        out.push({ type: "DIRT", tapCount: 0 });   // soft path 항상 통과
      } else if (gapSet.has(c)) {
        out.push({ type: "DIRT", tapCount: 0 });
      } else {
        out.push({ type: "HARD", tapCount: 0 });
      }
    }
    return out;
  }

  /**
   * depth에서의 soft path 중심 col(float, 0..GRID_WIDTH-1).
   * 두 사인 주파수 합으로 부드럽게 메안더링 — 직선이 아닌 자연스러운 곡선.
   * seed에 따라 시작 위상 달라져서 매치마다 다른 길.
   */
  private softPathCenter(depth: number): number {
    const phase = ((this.seed | 0) % 1000) * 0.001;
    const a = Math.sin(depth * 0.13 + phase * 6.28);
    const b = Math.sin(depth * 0.07 + phase * 12.56);
    const value = a * 0.6 + b * 0.4; // [-1, 1]
    const mid = (GRID_WIDTH - 1) / 2;
    return mid + value * mid * 0.7;  // 가장자리에 너무 붙지 않게 0.7 스케일
  }

  /**
   * 이 깊이가 HARD 띠인지 결정.
   *
   * 1) base 확률 통과 + 깊이 ≥ MIN_HARD_BAND_DEPTH.
   * 2) 직전 BAND_MIN_GAP_ROWS 행 안에 이미 띠가 있으면 취소(연속 띠 방지).
   *
   * 반환된 gapCols는 1~2개. 행 시드에서 결정적으로 추출.
   */
  private detectHardBand(depth: number): HardBand | null {
    if (depth < MIN_HARD_BAND_DEPTH) return null;

    const rng = this.bandRng(depth);
    if (rng.next() > HARD_BAND_BASE_PROB) return null;

    // 띠 간격 검사 — 위쪽 BAND_MIN_GAP_ROWS - 1 행 동안 base prob 통과한 적 있으면 충돌.
    for (let i = 1; i < BAND_MIN_GAP_ROWS; i++) {
      const upstream = depth - i;
      if (upstream < MIN_HARD_BAND_DEPTH) break;
      const upRng = this.bandRng(upstream);
      if (upRng.next() <= HARD_BAND_BASE_PROB) {
        return null;
      }
    }

    const numGaps = 1 + rng.nextInt(2); // 1 또는 2개
    const candidates: number[] = [];
    for (let c = 0; c < GRID_WIDTH; c++) candidates.push(c);
    const gapCols: number[] = [];
    for (let i = 0; i < numGaps; i++) {
      const idx = rng.nextInt(candidates.length);
      gapCols.push(candidates.splice(idx, 1)[0]);
    }
    return { gapCols };
  }

  /** 띠 검사 전용 RNG — base 분포 RNG와 시퀀스 분리(같은 depth라도 다른 시드 스큐). */
  private bandRng(depth: number): SeededRandom {
    return new SeededRandom(this.seed ^ (depth * 0x1f83d9ab));
  }

  private tierForDepth(depth: number): keyof typeof BLOCK_WEIGHTS_BY_TIER {
    if (depth < DEPTH_TIERS.SURFACE_END) return "surface";
    if (depth < DEPTH_TIERS.CRUST_END) return "crust";
    if (depth < DEPTH_TIERS.MANTLE_END) return "mantle";
    return "core";
  }

  /**
   * (col, depth)가 SAND 청크에 속하는지 결정적으로 판정.
   * 청크 좌표(chunkCol, chunkRow)를 해시 + 시드로 SAND/non-SAND 결정.
   * 같은 청크 내 셀들은 모두 SAND가 되어 4-연결 클러스터를 자연스럽게 형성.
   * 인접 청크가 동시에 SAND면 그 사이도 연결되어 더 큰 무더기가 만들어짐.
   */
  private isSandChunkCell(col: number, depth: number): boolean {
    if (depth < 0) return false;
    const chunkCol = Math.floor(col / SAND_CHUNK_WIDTH);
    const chunkRow = Math.floor(depth / SAND_CHUNK_HEIGHT);
    // 청크 좌표 해시 — seed와 함께 결정적 의사-난수.
    const hash =
      ((chunkCol * 73856093) ^ (chunkRow * 19349663) ^ (this.seed * 0x5bd1e995)) >>> 0;
    const r = (hash % 1000) / 1000;
    const tier = this.tierForDepth(depth);
    return r < SAND_CHUNK_PROB_BY_TIER[tier];
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Soft Path 블록 픽 — r ∈ [0,1)에 따라 DIRT/SAND/ROCK 결정. */
function pickSoftPathBlock(r: number): BlockType {
  if (r < SOFT_PATH_WEIGHTS.DIRT) return "DIRT";
  if (r < SOFT_PATH_WEIGHTS.DIRT + SOFT_PATH_WEIGHTS.SAND) return "SAND";
  return "ROCK";
}

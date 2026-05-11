import type { BlockType } from "./types";

/** 그리드 가로 칸 수. */
export const GRID_WIDTH = 7;

/** 한 칸 픽셀 크기 기준값(블록 크기는 canvas 폭/GRID_WIDTH로 동적 결정). */
export const BLOCK_PIXEL_SIZE = 64;

/** 60초 제한 — 다른 미니게임들과 동일. */
export const GAME_DURATION_SEC = 60;

/** 시작 후 카운트다운(3,2,1). */
export const COUNTDOWN_SEC = 3;

/**
 * 블록 파괴에 필요한 굴착 탭 수.
 * EMPTY/MAGMA는 굴착 불가/특수 처리.
 * BEDROCK은 사실상 불가능 값(MAX_SAFE_INTEGER)으로 영구 차단.
 */
export const BLOCK_TAP_COST: Record<BlockType, number> = {
  EMPTY: 0,
  DIRT: 1,
  SAND: 1,
  ROCK: 3,
  MINERAL: 1,
  BOMB: 1,
  HARD: 5,
  MAGMA: 0,
  BEDROCK: Number.MAX_SAFE_INTEGER,
};

/** 광물 1개당 깊이 보너스(m). */
export const MINERAL_BONUS_DEPTH = 5;

/** 폭탄 폭발 반경(블록 단위, 3x3 = 1). */
export const BOMB_BLAST_RADIUS = 1;

/**
 * SAND 클러스터 파괴 최대 셀 수.
 * 이 게임에서 클러스터 연쇄는 SAND 전용 — DIRT/ROCK/HARD/MINERAL 등은 단일 파괴.
 * BOMB는 3x3 BFS 연쇄(별도, 캡 없음).
 */
export const CLUSTER_MAX_SAND = 20;

/** 클러스터 BFS 한 ring(같은 거리) 당 파괴 지연(ms) — 파편/플래시가 물결처럼 퍼짐. */
export const CLUSTER_RING_DELAY_MS = 30;

/** BOMB 연쇄도 ring 단위로 지연 — 큰 폭탄밭 연쇄가 시각적으로 퍼져 보임. */
export const BOMB_RING_DELAY_MS = 45;

/** 마그마 접촉 시 스턴(ms). */
export const MAGMA_STUN_MS = 1500;

/** 깊이 단계 — 블록 분포가 바뀌는 경계와 테마 연출 트리거. */
export const DEPTH_TIERS = {
  SURFACE_END: 100,
  CRUST_END: 300,
  MANTLE_END: 500,
} as const;

/**
 * 깊이 단계별 블록 출현 확률 가중치. MapGenerator에서 정규화.
 * EMPTY는 카메라 위 미파괴 영역이라 분포에 안 포함.
 * BEDROCK은 surface엔 없고 깊을수록 더 빈번.
 */
/**
 * SAND는 weighted sample에서 빼고 MapGenerator의 chunk 패치로 배치 — 덩어리지게.
 * 아래 weights는 SAND 제외 분포.
 */
export const BLOCK_WEIGHTS_BY_TIER: Record<
  "surface" | "crust" | "mantle" | "core",
  Partial<Record<BlockType, number>>
> = {
  surface: { DIRT: 0.95, ROCK: 0.04, MINERAL: 0.01 },
  crust: { DIRT: 0.58, ROCK: 0.3, HARD: 0.05, MINERAL: 0.05, BEDROCK: 0.02 },
  mantle: {
    DIRT: 0.36,
    ROCK: 0.28,
    HARD: 0.1,
    MINERAL: 0.08,
    BOMB: 0.08,
    MAGMA: 0.05,
    BEDROCK: 0.05,
  },
  core: {
    DIRT: 0.26,
    ROCK: 0.22,
    HARD: 0.05,
    MINERAL: 0.2,
    BOMB: 0.17,
    MAGMA: 0.05,
    BEDROCK: 0.05,
  },
};

/**
 * SAND 청크 크기 (가로 × 세로).
 * 같은 청크 안의 셀은 모두 SAND로 묶여 4-연결 클러스터 형성 → 한 번에 연쇄.
 */
export const SAND_CHUNK_WIDTH = 3;
export const SAND_CHUNK_HEIGHT = 2;

/**
 * 청크 단위 SAND 출현 확률(tier별).
 * 예: 0.30 → 청크의 30%가 SAND, 셀 기준 약 30%×6=18% 밀도.
 */
export const SAND_CHUNK_PROB_BY_TIER: Record<
  "surface" | "crust" | "mantle" | "core",
  number
> = {
  surface: 0.30,
  crust: 0.25,
  mantle: 0.20,
  core: 0.15,
};

/**
 * Soft Path — 시드 기반으로 메안더링하는 "쉬운 길".
 * 이 길 안에는 DIRT / SAND / ROCK만 배치(HARD·BEDROCK·MAGMA·BOMB·MINERAL 모두 제거).
 * 플레이어가 이 길을 따라가면 빠르고 시원하게 내려가지만 광물 보너스는 못 챙김 — 전략 선택.
 */

/** 길 폭의 절반(셀). 1.2 → 평균 2-3 셀 폭. */
export const SOFT_PATH_HALF_WIDTH = 1.2;

/** Soft Path 내부 블록 분포 (합=1). 가벼운 길이라 단순 분포. */
export const SOFT_PATH_WEIGHTS: { DIRT: number; SAND: number; ROCK: number } = {
  DIRT: 0.50,
  SAND: 0.30,
  ROCK: 0.20,
};

/** A/D/S 키 매핑. */
export const KEY_MAP = {
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  drill: ["KeyS", "Space", "ArrowDown"],
} as const;

/** 서버 진행도 보고 주기(ms). */
export const DEPTH_REPORT_INTERVAL_MS = 1000;

// ============================================================
//  Visual/feel constants
// ============================================================

/** 플레이어 낙하 애니메이션 속도(cells / sec). depth가 증가하면 visualDepth가 이 속도로 따라감. */
export const VISUAL_FALL_BLOCKS_PER_SEC = 28;

/** 파편 입자 평균 수명(ms). */
export const PARTICLE_LIFETIME_MS = 700;

/** 파편 입자 중력(cells / sec²). */
export const PARTICLE_GRAVITY = 32;

/** 파편 초기 vy 범위(cells / sec). 음수=위로. */
export const PARTICLE_INITIAL_VY = -7;

/** 파편 초기 vx 최대 절대값(cells / sec). */
export const PARTICLE_INITIAL_VX_MAX = 4;

/** 블록 한 개 파괴 시 생성 입자 수. */
export const PARTICLES_PER_BLOCK = 6;

/** 폭탄 폭발음 / 화면 흔들기 강도(px). */
export const BOMB_SHAKE_PX = 8;

/** 화면 흔들기 지속 시간(ms). */
export const SHAKE_DURATION_MS = 220;

import type {
  HoleSlot,
  Phase1Config,
  Phase2Config,
  TransitionConfig,
} from "../types/game";

export const GAME_TITLE = "당근을 지켜라!";

export const READY_CONFIG = {
  durationMs: 4_000,
  message: "토끼만 잡으세요!",
} as const;

export const PHASE1_CONFIG: Phase1Config = {
  durationMs: 25_000,
  spawnIntervalMs: { min: 300, max: 480 },
  visibleDurationMs: 1_650,
  rabbitProbability: 0.8,
  rows: 3,
  columns: 4,
};

export const PHASE2_CONFIG: Phase2Config = {
  durationMs: 25_000,
  spawnIntervalMs: { min: 720, max: 1_080 },
  visibleDurationMs: { min: 1_650, max: 2_650 },
  rabbitProbability: 0.65,
  minDistance: 88,
  maxSpawnAttempts: 18,
  entitySize: 132,
  spawnBurstCount: { min: 2, max: 4 },
  spawnBurstStaggerMs: { min: 110, max: 240 },
  safePadding: {
    top: 144,
    right: 68,
    bottom: 44,
    left: 68,
  },
};

export const TRANSITION_CONFIG: TransitionConfig = {
  durationMs: 5_000,
  title: "2라운드!",
  message: "땅굴이 이동하고 토끼가 더 빨라집니다!",
};

export const ENTITY_ANIMATION_MS = {
  spawning: 140,
  hit: 560,
  despawning: 90,
} as const;

export const COMBO_RESET_MS = 5_000;

export const HOLE_SLOTS: HoleSlot[] = Array.from(
  { length: PHASE1_CONFIG.rows * PHASE1_CONFIG.columns },
  (_, index) => ({
    index,
    row: Math.floor(index / PHASE1_CONFIG.columns),
    column: index % PHASE1_CONFIG.columns,
  }),
);

export const HUD_PHASE_LABELS = {
  ready: "Ready",
  phase1: "Phase 1",
  transition: "Transition",
  phase2: "Phase 2",
  finished: "Finished",
} as const;

export const SCORE_RULES = {
  phase1: {
    rabbitBase: 10,
    foxPenalty: -15,
  },
  phase2: {
    rabbitBase: 15,
    foxPenalty: -20,
  },
} as const;

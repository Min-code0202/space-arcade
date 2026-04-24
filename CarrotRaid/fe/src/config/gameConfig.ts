import type {
  HoleSlot,
  Phase1Config,
  Phase2Config,
  TransitionConfig,
} from "../types/game";

export const GAME_TITLE = "당근을 지켜라!";

export const READY_CONFIG = {
  durationMs: 6_000,
  message: "토끼만 잡으세요!",
} as const;

export const PHASE1_CONFIG: Phase1Config = {
  durationMs: 25_000,
  spawnIntervalMs: { min: 340, max: 520 },
  visibleDurationMs: [
    { untilMs: 10_000, durationMs: 1_400 },
    { untilMs: 20_000, durationMs: 850 },
    { untilMs: Number.POSITIVE_INFINITY, durationMs: 700 },
  ],
  rabbitProbability: 0.8,
  rows: 3,
  columns: 4,
  spawnBurstCount: { min: 1, max: 1 },
  maxActiveEntities: 3,
};

export const PHASE2_CONFIG: Phase2Config = {
  durationMs: 25_000,
  spawnIntervalMs: { min: 340, max: 560 },
  visibleDurationMs: [
    { untilMs: 10_000, durationMs: 1_700 },
    { untilMs: 20_000, durationMs: 1_100 },
    { untilMs: Number.POSITIVE_INFINITY, durationMs: 700 },
  ],
  rabbitProbability: 0.65,
  rows: 3,
  columns: 6,
  spawnBurstCount: { min: 5, max: 8 },
  spawnBurstStaggerMs: { min: 35, max: 95 },
  maxActiveRabbits: 3,
  maxActiveFoxes: 5,
};

export const TRANSITION_CONFIG: TransitionConfig = {
  durationMs: 6_000,
  title: "2라운드!",
  message: "땅굴이 더 많아집니다!",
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

export const PHASE2_HOLE_SLOTS: HoleSlot[] = Array.from(
  { length: PHASE2_CONFIG.rows * PHASE2_CONFIG.columns },
  (_, index) => ({
    index,
    row: Math.floor(index / PHASE2_CONFIG.columns),
    column: index % PHASE2_CONFIG.columns,
  }),
);

export const HUD_PHASE_LABELS = {
  waiting: "Waiting",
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
  goldenRabbitBase: 100,
} as const;

export const GOLDEN_RABBIT_CONFIG = {
  perRoundMin: 3,
  perRoundMax: 4,
  earliestOffsetMs: 1_500,
  latestOffsetBeforeEndMs: 2_000,
  phase1VisibleFactor: 0.8,
  phase2VisibleDurationMs: 620,
} as const;

import type { AccuracyTier, RankingParticipant, RealmName } from "./types";

export const PLUM_BLOSSOM_WORLD = {
  width: 1280,
  height: 720,
  aspectRatio: 16 / 9,
  baseY: 78,
  platformHeight: 30,
  basePlatformWidth: 170,
  activeSpawnInset: 350,
  activeFadeDuration: 120,
  slashEffectDuration: 260,
  discipleSlashReadyDuration: 100,
  discipleSlashStartDuration: 100,
  discipleSlashMainDuration: 130,
  discipleSlashFinishDuration: 150,
  settleDuration: 140,
  perfectFlashDuration: 180,
  failureDuration: 780,
  playerWidth: 214,
  playerHeight: 286,
  playerLift: 18,
  playerDepthOffset: -14,
  cameraLead: 280,
  cameraSmoothing: 5.8,
  gravity: 1480,
  petalGravity: 540,
} as const;

export const GAME_SESSION = {
  durationMs: 60000,
  gameOverHoldMs: 1200,
} as const;

export const SCORE_RULES = {
  baseScore: 10,
  perfectThreshold: 0.98,
  greatThreshold: 0.9,
  goodThreshold: 0.75,
  bonuses: {
    perfect: 8,
    great: 5,
    good: 2,
    normal: 0,
    miss: 0,
  } satisfies Record<AccuracyTier, number>,
  labels: {
    perfect: "매화만리향",
    great: "매화점점",
    good: "매화락락",
    normal: "매화접무",
    miss: "수련 실패",
  } satisfies Record<AccuracyTier, string>,
} as const;

export const READY_SEQUENCE = {
  totalDuration: 4000,
  subtitle: "호흡을 가다듬으세요!",
} as const;

export const STAGE_LINES = [
  "이십사수매화검법",
  "검로가 이어진다",
  "꽃잎이 검기를 따른다",
] as const;

export const DIFFICULTY_TIERS = [
  { minFloor: 0, maxFloor: 5, speedMin: 470, speedMax: 590, spawnDelay: 200 },
  {
    minFloor: 6,
    maxFloor: 15,
    speedMin: 590,
    speedMax: 770,
    spawnDelay: 180,
  },
  {
    minFloor: 16,
    maxFloor: 26,
    speedMin: 770,
    speedMax: 980,
    spawnDelay: 165,
  },
  {
    minFloor: 27,
    maxFloor: 40,
    speedMin: 980,
    speedMax: 1260,
    spawnDelay: 150,
  },
  {
    minFloor: 41,
    maxFloor: Number.POSITIVE_INFINITY,
    speedMin: 1260,
    speedMax: 1610,
    spawnDelay: 140,
  },
] as const;

export const REALM_THRESHOLDS: Array<{ minFloor: number; realm: RealmName }> = [
  { minFloor: 0, realm: "이류" },
  { minFloor: 6, realm: "초절정" },
  { minFloor: 16, realm: "화경" },
  { minFloor: 27, realm: "현경" },
  { minFloor: 41, realm: "생사경" },
];

export const REALM_MILESTONES = [
  { floor: 6, title: "초절정의 경지", subtitle: "꽃잎조차 검로를 따라온다" },
  { floor: 16, title: "화경의 문턱", subtitle: "자하의 기운이 몸을 감싼다" },
  { floor: 27, title: "현경의 기세", subtitle: "일검일화의 경지가 열린다" },
  {
    floor: 41,
    title: "생사경에 이르렀다",
    subtitle: "매화 아래 검심이 완성된다",
  },
] as const;

export const DEFAULT_RANKING_SEED: RankingParticipant[] = [
  { nickname: "청명", score: 428, floor: 37, lastSuccessAt: 15500 },
  { nickname: "유설", score: 364, floor: 31, lastSuccessAt: 14900 },
  { nickname: "백운", score: 296, floor: 24, lastSuccessAt: 13800 },
  { nickname: "홍매", score: 252, floor: 21, lastSuccessAt: 13300 },
  { nickname: "검로", score: 216, floor: 18, lastSuccessAt: 12800 },
  { nickname: "설화", score: 178, floor: 15, lastSuccessAt: 12100 },
  { nickname: "유진", score: 142, floor: 12, lastSuccessAt: 11200 },
];

export const TOOLTIP_COPY = {
  intro: "이십사수매화검법으로 목재 발판을 정확히 베어 쌓아 올리십시오.",
  detail: "완벽한 일검은 매화만리향 판정을 받아 너비 손실 없이 이어집니다.",
} as const;

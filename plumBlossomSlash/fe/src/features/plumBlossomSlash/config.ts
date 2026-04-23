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
  manrihyangThreshold: 0.97,
  bunbunThreshold: 0.9,
  jeomjeomThreshold: 0.8,
  mangaeThreshold: 0.6,
  rakrakThreshold: 0.4,
  bonuses: {
    manrihyang: 10,
    bunbun: 8,
    jeomjeom: 6,
    mangae: 4,
    rakrak: 2,
    normal: 0,
    miss: 0,
  } satisfies Record<AccuracyTier, number>,
  labels: {
    manrihyang: "매화만리향",
    bunbun: "매화분분",
    jeomjeom: "매화점점",
    mangae: "매화만개",
    rakrak: "매화락락",
    normal: "일반 절단",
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
  { minFloor: 0, maxFloor: 5, speedMin: 400, speedMax: 500, spawnDelay: 215 },
  {
    minFloor: 6,
    maxFloor: 15,
    speedMin: 500,
    speedMax: 650,
    spawnDelay: 195,
  },
  {
    minFloor: 16,
    maxFloor: 26,
    speedMin: 650,
    speedMax: 830,
    spawnDelay: 175,
  },
  {
    minFloor: 27,
    maxFloor: 40,
    speedMin: 830,
    speedMax: 1070,
    spawnDelay: 160,
  },
  {
    minFloor: 41,
    maxFloor: Number.POSITIVE_INFINITY,
    speedMin: 1070,
    speedMax: 1370,
    spawnDelay: 150,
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
  { nickname: "백천", score: 364, floor: 31, lastSuccessAt: 14900 },
  { nickname: "유설", score: 296, floor: 24, lastSuccessAt: 13800 },
  { nickname: "예찬이", score: 216, floor: 18, lastSuccessAt: 12800 },
  { nickname: "매화", score: 178, floor: 15, lastSuccessAt: 12100 },
  { nickname: "진", score: 142, floor: 12, lastSuccessAt: 11200 },
  { nickname: "바보", score: 112, floor: 10, lastSuccessAt: 10000 },
];

export const TOOLTIP_COPY = {
  intro: "이십사수매화검법으로 목재 발판을 정확히 베어 쌓아 올리십시오",
} as const;

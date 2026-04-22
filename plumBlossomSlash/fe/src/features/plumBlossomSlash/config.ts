import type { AccuracyTier, RankingParticipant, RealmName } from "./types";

export const PLUM_BLOSSOM_WORLD = {
  width: 1280,
  height: 720,
  aspectRatio: 16 / 9,
  baseY: 78,
  platformHeight: 34,
  basePlatformWidth: 320,
  activeSpawnInset: 260,
  activeFadeDuration: 120,
  slashEffectDuration: 260,
  discipleSlashReadyDuration: 180,
  discipleSlashStartDuration: 180,
  discipleSlashMainDuration: 220,
  discipleSlashFinishDuration: 260,
  settleDuration: 140,
  perfectFlashDuration: 180,
  failureDuration: 780,
  playerWidth: 148,
  playerHeight: 196,
  playerLift: 18,
  playerDepthOffset: -10,
  cameraLead: 250,
  cameraSmoothing: 5.8,
  gravity: 1480,
  petalGravity: 540,
} as const;

export const GAME_SESSION = {
  durationMs: 60000,
  retryDelayMs: 720,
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
    perfect: "매화만개",
    great: "매화점점",
    good: "낙화유흔",
    normal: "매화일섬",
    miss: "수련 실패",
  } satisfies Record<AccuracyTier, string>,
} as const;

export const READY_SEQUENCE = {
  totalDuration: 4000,
  title: "자하신공 운기",
  subtitle: "심법을 가다듬어라",
} as const;

export const STAGE_LINES = [
  "이십사수매화검법",
  "검로가 이어진다",
  "꽃잎이 검기를 따른다",
] as const;

export const FAILURE_LINES = [
  "검로가 끊겼다",
  "수련 실패",
  "발검이 빗나갔다",
] as const;

export const DIFFICULTY_TIERS = [
  { minFloor: 0, maxFloor: 9, speedMin: 460, speedMax: 540, spawnDelay: 220 },
  { minFloor: 10, maxFloor: 24, speedMin: 540, speedMax: 630, spawnDelay: 195 },
  { minFloor: 25, maxFloor: 49, speedMin: 630, speedMax: 730, spawnDelay: 170 },
  {
    minFloor: 50,
    maxFloor: Number.POSITIVE_INFINITY,
    speedMin: 730,
    speedMax: 840,
    spawnDelay: 155,
  },
] as const;

export const REALM_THRESHOLDS: Array<{ minFloor: number; realm: RealmName }> = [
  { minFloor: 0, realm: "삼류" },
  { minFloor: 10, realm: "이류" },
  { minFloor: 20, realm: "일류" },
  { minFloor: 35, realm: "절정" },
  { minFloor: 50, realm: "초절정" },
  { minFloor: 70, realm: "화경" },
  { minFloor: 90, realm: "현경" },
  { minFloor: 120, realm: "생사경" },
];

export const REALM_MILESTONES = [
  { floor: 10, title: "이류의 경지", subtitle: "검광이 한층 정제된다" },
  { floor: 20, title: "일류의 경지", subtitle: "매화검의 기백이 선연하다" },
  { floor: 35, title: "절정의 경지", subtitle: "검과 심법이 하나가 된다" },
  { floor: 50, title: "초절정의 경지", subtitle: "꽃잎조차 검로를 따라온다" },
  { floor: 70, title: "화경의 문턱", subtitle: "자하의 기운이 몸을 감싼다" },
  { floor: 90, title: "현경의 기세", subtitle: "일검일화의 경지가 열린다" },
  {
    floor: 120,
    title: "생사경에 이르렀다",
    subtitle: "매화 아래 검심이 완성된다",
  },
] as const;

export const DEFAULT_RANKING_SEED: RankingParticipant[] = [
  { nickname: "청운", score: 428, floor: 37, lastSuccessAt: 15500 },
  { nickname: "소연", score: 364, floor: 31, lastSuccessAt: 14900 },
  { nickname: "백린", score: 296, floor: 24, lastSuccessAt: 13800 },
  { nickname: "유진", score: 252, floor: 21, lastSuccessAt: 13300 },
  { nickname: "설화", score: 216, floor: 18, lastSuccessAt: 12800 },
  { nickname: "도윤", score: 178, floor: 15, lastSuccessAt: 12100 },
  { nickname: "아린", score: 142, floor: 12, lastSuccessAt: 11200 },
];

export const TOOLTIP_COPY = {
  intro: "이십사수매화검법으로 대나무를 정확히 베어 쌓아 올리십시오.",
  detail: "완벽한 일검은 매화만개 판정을 받아 너비 손실 없이 이어집니다.",
  failure: "현재 대나무와 새 대나무의 겹친 영역이 0이면 즉시 수련 종료",
} as const;

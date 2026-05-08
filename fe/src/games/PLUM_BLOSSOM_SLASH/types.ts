export type GameStatus = "ready" | "playing" | "gameOver" | "result";

export type PlatformState =
  | "spawning"
  | "moving"
  | "resolving"
  | "stacked"
  | "falling"
  | "missed";

export type PlatformKind =
  | "basePlatform"
  | "activePlatform"
  | "stackedPlatform";

export type DiscipleState = "idle" | "slash" | "recover" | "falling";

export type AccuracyTier =
  | "manrihyang"
  | "bunbun"
  | "jeomjeom"
  | "mangae"
  | "rakrak"
  | "normal"
  | "miss";

export type RealmName =
  | "이류"
  | "초절정"
  | "화경"
  | "현경"
  | "생사경";

export interface PlatformEntity {
  id: string;
  kind: PlatformKind;
  state: PlatformState;
  centerX: number;
  y: number;
  width: number;
  height: number;
  textureOffset: number;
  textureSpan: number;
  createdAt: number;
  velocityX?: number;
  boundsMinX?: number;
  boundsMaxX?: number;
}

export interface FloatingText {
  id: string;
  x: number;
  y: number;
  title: string;
  subtitle?: string;
  tone: "score" | "accuracy" | "failure" | "realm";
  accent?: AccuracyTier;
  createdAt: number;
  duration: number;
}

export interface ActivePlatformMotionState {
  id: string;
  state: PlatformState;
  centerX: number;
  y: number;
  width: number;
  height: number;
  textureOffset: number;
  textureSpan: number;
  focusY: number;
  createdAt: number;
  velocityX: number;
  boundsMinX: number;
  boundsMaxX: number;
}

export interface DiscipleMotionState extends DisciplePose {
  focusY: number;
}

export interface CenterBanner {
  id: string;
  title: string;
  tone: "realm" | "failure";
  createdAt: number;
  duration: number;
}

export interface DisciplePose {
  x: number;
  y: number;
  rotation: number;
  fallVelocity: number;
  fallAngularVelocity: number;
  state: DiscipleState;
  stateSince: number;
}

export interface RankingParticipant {
  nickname: string;
  score: number;
  floor: number;
  lastSuccessAt: number;
  rank?: number;
  isCurrentPlayer?: boolean;
}

export interface ReadyDisplay {
  subtitle: string;
  countdownText: string;
}

export interface PlumBlossomSlashResult {
  score: number;
  floor: number;
  realm: RealmName;
  lastSuccessAt: number;
  platformPayload: {
    type: "END_MINIGAME";
    payload: {
      score: number;
    };
  };
}

export interface PlumBlossomSlashSnapshot {
  status: GameStatus;
  score: number;
  floor: number;
  realm: RealmName;
  bestScore: number;
  bestFloor: number;
  bestLastSuccessAt: number;
  lastSuccessAt: number;
  rank: number;
  timeLeftMs: number;
  readyDisplay: ReadyDisplay;
  statusLine: string;
  tooltipForcedOpen: boolean;
  focusY: number;
  platforms: PlatformEntity[];
  activePlatform: PlatformEntity | null;
  floatingTexts: FloatingText[];
  centerBanner: CenterBanner | null;
  flashTone: "perfect" | "failure" | "realm" | null;
  flashProgress: number;
  disciple: DisciplePose;
  rankingBoard: RankingParticipant[];
  result: PlumBlossomSlashResult | null;
}

export interface PlumBlossomSlashModuleProps {
  onFinish?: (result: PlumBlossomSlashResult) => void;
  playerName?: string;
  gameLoadAt: number;
  liveRanking?: RankingParticipant[] | null;
  sendScore: (payload: {
    score: number;
    floor: number;
    lastSuccessAt: number;
  }) => void;
  sendEnd: (payload: { score: number }) => void;
  /** BE serverNow 기반 wall-clock 보정 함수. 미지정 시 Date.now() fallback. */
  getServerTime?: () => number;
}

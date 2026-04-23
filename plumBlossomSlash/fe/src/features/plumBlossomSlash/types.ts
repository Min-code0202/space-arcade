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
  | "stackedPlatform"
  | "cutPiece";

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
  | "삼류"
  | "이류"
  | "일류"
  | "절정"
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

export interface CutPieceEntity extends PlatformEntity {
  rotation: number;
  angularVelocity: number;
  velocityY: number;
}

export interface PetalParticle {
  id: string;
  x: number;
  y: number;
  size: number;
  rotation: number;
  spin: number;
  velocityX: number;
  velocityY: number;
  createdAt: number;
  duration: number;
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

export interface SlashEffect {
  id: string;
  x: number;
  y: number;
  height: number;
  createdAt: number;
  duration: number;
  tone: "normal" | "perfect" | "failure";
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
  subtitle?: string;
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
  bestRealm: RealmName;
  rank: number;
  timeLeftMs: number;
  readyDisplay: ReadyDisplay;
  statusLine: string;
  tooltipForcedOpen: boolean;
  focusY: number;
  platforms: PlatformEntity[];
  activePlatform: PlatformEntity | null;
  cutPieces: CutPieceEntity[];
  petals: PetalParticle[];
  floatingTexts: FloatingText[];
  slashEffect: SlashEffect | null;
  centerBanner: CenterBanner | null;
  flashTone: "perfect" | "failure" | null;
  flashProgress: number;
  disciple: DisciplePose;
  rankingBoard: RankingParticipant[];
  result: PlumBlossomSlashResult | null;
}

export interface PlumBlossomSlashModuleProps {
  onFinish?: (result: PlumBlossomSlashResult) => void;
  playerName?: string;
  rankingSeed?: RankingParticipant[];
}

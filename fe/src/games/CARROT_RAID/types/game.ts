import type {
  EndMinigamePayload,
  RankMinigamePayload,
  RankUpdateMinigamePayload,
  ScoreUpdateMinigamePayload,
  StartMinigamePayload,
} from "../socket/types";
import type { GameSeed } from "../utils/seededRandom";

export type CharacterType = 'rabbit' | 'fox';

export type GamePhase =
  | 'waiting'
  | 'ready'
  | 'phase1'
  | 'transition'
  | 'phase2'
  | 'finished';

export type SpawnState = 'spawning' | 'visible' | 'hit' | 'despawning';

export type SoundEffectName =
  | 'rabbitHit'
  | 'foxHit'
  | 'hammerSwing'
  | 'bgm'
  | 'countdown'
  | 'goldenHit';

export interface Range {
  min: number;
  max: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface SpawnPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface VisibleDurationTier {
  untilMs: number;
  durationMs: number;
}

export type VisibleDurationRamp = readonly VisibleDurationTier[];

export interface HoleSlot {
  index: number;
  row: number;
  column: number;
}

export interface BaseSpawnEntity {
  id: string;
  type: CharacterType;
  state: SpawnState;
  createdAt: number;
  expiresAt: number;
  clicked: boolean;
  isGolden?: boolean;
}

export interface Phase1SlotEntity extends BaseSpawnEntity {
  kind: 'phase1';
  slotIndex: number;
}

export interface Phase2Entity extends BaseSpawnEntity {
  kind: 'phase2';
  slotIndex: number;
}

export interface Phase1Config {
  durationMs: number;
  spawnIntervalMs: Range;
  visibleDurationMs: VisibleDurationRamp;
  rabbitProbability: number;
  rows: number;
  columns: number;
  spawnBurstCount: Range;
  maxActiveEntities: number;
}

export interface Phase2Config {
  durationMs: number;
  spawnIntervalMs: Range;
  visibleDurationMs: VisibleDurationRamp;
  rabbitProbability: number;
  rows: number;
  columns: number;
  spawnBurstCount: Range;
  spawnBurstStaggerMs: Range;
  maxActiveRabbits: number;
  maxActiveFoxes: number;
}

export interface TransitionConfig {
  durationMs: number;
  title: string;
  message: string;
}

export interface GameStats {
  rabbitsHit: number;
  rabbitsMissed: number;
  foxesHit: number;
}

export interface GameResult {
  score: number;
  combo: number;
  maxCombo: number;
  stats: GameStats;
  finishedAt: string;
}

export interface RankingEntry {
  id: string;
  name: string;
  score: number;
  rank: number;
  isCurrentUser: boolean;
}

export interface RankingBoardState {
  entries: RankingEntry[];
  displayedEntries: RankingEntry[];
  myEntry: RankingEntry | null;
  isLive: boolean;
}

export interface PhaseOverlayContent {
  label?: string;
  title: string;
  message: string;
  demoClick?: boolean;
}

export interface CarrotDefenseGameProps {
  onFinish?: (result: GameResult) => void;
  className?: string;
  seed?: GameSeed;
  nickname?: string;
  matchInfo: StartMinigamePayload | null;
  liveRanking: RankUpdateMinigamePayload | null;
  finalRanking: RankMinigamePayload | null;
  sendScore: (payload: ScoreUpdateMinigamePayload) => void;
  sendEnd: (payload: EndMinigamePayload) => void;
  /** App level useServerClock에서 받은 BE 시각 추정 함수. */
  getServerTime?: () => number;
}

export interface CarrotDefenseGameState {
  phase: GamePhase;
  score: number;
  combo: number;
  timeRemainingMs: number;
  phase1Slots: Array<Phase1SlotEntity | null>;
  phase2Entities: Phase2Entity[];
  overlay: PhaseOverlayContent | null;
  stats: GameStats;
}

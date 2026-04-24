import type { GameSeed } from "../utils/seededRandom";

export type CharacterType = 'rabbit' | 'fox';

export type GamePhase = 'ready' | 'phase1' | 'transition' | 'phase2' | 'finished';

export type SpawnState = 'spawning' | 'visible' | 'hit' | 'despawning';

export type SoundEffectName =
  | 'rabbitHit'
  | 'foxHit'
  | 'phaseTransition'
  | 'gameEnd';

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

export interface EndMinigameMessage {
  type: "END_MINIGAME";
  payload: {
    score: number;
  };
}

export interface ScoreUpdateMinigameMessage {
  type: "SCORE_UPDATE_MINIGAME";
  payload: {
    score: number;
    combo: number;
    sentAt: string;
  };
}

export interface RankMinigameParticipant {
  nickname: string;
  rank: string;
  score: number;
}

export interface RankMinigameMessage {
  type: "RANK_MINIGAME";
  payload: {
    rank: string;
    score: string;
    participants: RankMinigameParticipant[];
  };
}

export interface RealtimeRankMinigameMessage {
  type: "RANK_UPDATE_MINIGAME";
  payload: {
    rank: string;
    score: string;
    participants: RankMinigameParticipant[];
    updatedAt: string;
  };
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

export interface MinigameSocketTransport {
  send: (message: EndMinigameMessage | ScoreUpdateMinigameMessage) => void;
}

export type MinigameSocketIncomingMessage =
  | RankMinigameMessage
  | RealtimeRankMinigameMessage;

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
  socket?: WebSocket | null;
  nickname?: string;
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

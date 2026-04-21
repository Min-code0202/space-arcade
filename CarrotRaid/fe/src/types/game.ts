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
}

export interface Phase1SlotEntity extends BaseSpawnEntity {
  kind: 'phase1';
  slotIndex: number;
}

export interface Phase2Entity extends BaseSpawnEntity {
  kind: 'phase2';
  position: Point;
  size: number;
}

export interface Phase1Config {
  durationMs: number;
  spawnIntervalMs: Range;
  visibleDurationMs: number;
  rabbitProbability: number;
  rows: number;
  columns: number;
}

export interface Phase2Config {
  durationMs: number;
  spawnIntervalMs: Range;
  visibleDurationMs: Range;
  rabbitProbability: number;
  minDistance: number;
  maxSpawnAttempts: number;
  entitySize: number;
  spawnBurstCount: Range;
  spawnBurstStaggerMs: Range;
  safePadding: SpawnPadding;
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
  stats: GameStats;
  finishedAt: string;
}

export interface PhaseOverlayContent {
  title: string;
  message: string;
  countdown?: number;
}

export interface CarrotDefenseGameProps {
  onFinish?: (result: GameResult) => void;
  className?: string;
  seed?: GameSeed;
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

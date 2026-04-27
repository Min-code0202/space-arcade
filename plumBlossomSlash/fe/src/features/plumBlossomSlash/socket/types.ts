export interface BroadcastEnvelope<T = unknown> {
  eventType: string;
  payload: T;
}

export interface ErrorEnvelope<T = unknown> {
  type: string;
  payload: T;
}

export type BlossomJoinPayload = Record<string, never>;

export interface BlossomScoreUpdatePayload {
  score: number;
  floor: number;
  lastSuccessAt: number;
}

export interface EndMinigamePayload {
  score: number;
}

export interface BlossomRankingParticipant {
  nickname: string;
  score: number;
  floor: number;
  lastSuccessAt: number;
  rank: number;
}

export interface BlossomRankingUpdatePayload {
  participants: BlossomRankingParticipant[];
  updatedAt: string;
}

export interface RankMinigamePayload {
  rank: number;
  score: number;
  participants: BlossomRankingParticipant[];
}

export interface SocketErrorPayload {
  message: string;
  code?: string;
}

export type OutgoingMessage =
  | BroadcastEnvelope<BlossomJoinPayload>
  | BroadcastEnvelope<BlossomScoreUpdatePayload>
  | BroadcastEnvelope<EndMinigamePayload>;

export interface IncomingMessage<T = unknown> {
  key: string;
  eventType?: string;
  type?: string;
  payload: T;
}

export const BLOSSOM_EVENT_TYPES = {
  JOIN: "BLOSSOM_JOIN",
  SCORE_UPDATE: "BLOSSOM_SCORE_UPDATE",
  END_MINIGAME: "BLOSSOM_END_MINIGAME",
  RANKING_UPDATE: "BLOSSOM_RANKING_UPDATE",
  FINAL_RANKING: "BLOSSOM_FINAL_RANKING",
  ERROR: "BLOSSOM_ERROR",
  GAME_LOAD: "GAME_LOAD",
} as const;

export interface GameLoadTimer {
  durationSeconds: number;
  serverNow: string;
  serverStartedAt: string;
}

export interface GameLoadPayload {
  gameType: string;
  estimatedSeconds?: number;
  timer: GameLoadTimer;
}

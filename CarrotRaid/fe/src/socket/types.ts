export interface SocketEnvelope<T = unknown> {
  type: string;
  payload: T;
}

export type ReadyMinigamePayload = Record<string, never>;

export interface ScoreUpdateMinigamePayload {
  score: number;
  combo: number;
  sentAt: string;
}

export interface EndMinigamePayload {
  score: number;
}

export interface StartMinigamePayload {
  matchId: string;
  serverNow: string;
  scheduledStartAt: string;
  seed: number;
  readyDurationMs: number;
  phase1DurationMs: number;
  transitionDurationMs: number;
  phase2DurationMs: number;
}

export interface MinigameParticipant {
  nickname: string;
  rank: string;
  score: number;
}

export interface RankUpdateMinigamePayload {
  rank: string;
  score: string;
  participants: MinigameParticipant[];
  updatedAt: string;
}

export interface RankMinigamePayload {
  rank: string;
  score: string;
  participants: MinigameParticipant[];
}

export interface SocketErrorPayload {
  message: string;
  code?: string;
}

export type OutgoingMessage =
  | SocketEnvelope<ReadyMinigamePayload>
  | SocketEnvelope<ScoreUpdateMinigamePayload>
  | SocketEnvelope<EndMinigamePayload>;

export const CARROT_TYPES = {
  READY: "CARROT_READY",
  SCORE_UPDATE: "CARROT_SCORE_UPDATE",
  END: "END_MINIGAME",
  START: "CARROT_START",
  RANK_UPDATE: "CARROT_RANKING_UPDATE",
  RANK_FINAL: "RANK_MINIGAME",
  ERROR: "CARROT_ERROR",
} as const;

export const CARROT_EVENT_TYPES = {
  READY: "CARROT_READY",
  SCORE_UPDATE: "CARROT_SCORE_UPDATE",
  END: "CARROT_END_MINIGAME",
} as const;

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
  READY: "READY_MINIGAME",
  SCORE_UPDATE: "SCORE_UPDATE_MINIGAME",
  END: "END_MINIGAME",
  START: "START_MINIGAME",
  RANK_UPDATE: "RANK_UPDATE_MINIGAME",
  RANK_FINAL: "RANK_MINIGAME",
} as const;

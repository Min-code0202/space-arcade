export interface SocketEnvelope<T = unknown> {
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
  | SocketEnvelope<BlossomJoinPayload>
  | SocketEnvelope<BlossomScoreUpdatePayload>
  | SocketEnvelope<EndMinigamePayload>;

export type IncomingMessage =
  | SocketEnvelope<BlossomRankingUpdatePayload>
  | SocketEnvelope<RankMinigamePayload>
  | SocketEnvelope<SocketErrorPayload>;

export const BLOSSOM_TYPES = {
  JOIN: "BLOSSOM_JOIN",
  SCORE_UPDATE: "BLOSSOM_SCORE_UPDATE",
  RANKING_UPDATE: "BLOSSOM_RANKING_UPDATE",
  END_MINIGAME: "END_MINIGAME",
  RANK_MINIGAME: "RANK_MINIGAME",
} as const;

export const BLOSSOM_EVENT_TYPES = {
  JOIN: "BLOSSOM_JOIN",
  SCORE_UPDATE: "BLOSSOM_SCORE_UPDATE",
  END_MINIGAME: "BLOSSOM_END_MINIGAME",
} as const;

export interface ScoreUpdateMinigamePayload {
  score: number;
  combo: number;
  sentAt: string;
}

export interface EndMinigamePayload {
  score: number;
}

// 공용 minigameSync 마이그레이션 후: serverNow / scheduledStartAt은 epoch ms.
// BE가 ISO 문자열로 보내는 경우 App.tsx normalize 함수에서 toEpochMs로 변환.
export interface StartMinigamePayload {
  matchId: string;
  serverNow: number;
  scheduledStartAt: number;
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

export const CARROT_TYPES = {
  READY: "CARROT_READY",
  SCORE_UPDATE: "CARROT_SCORE_UPDATE",
  END: "END_MINIGAME",
  START: "CARROT_START",
  RANK_UPDATE: "CARROT_RANKING_UPDATE",
  RANK_FINAL: "CARROT_FINAL_RANKING",
  ERROR: "CARROT_ERROR",
  GAME_LOAD: "GAME_LOAD",
} as const;

export const CARROT_EVENT_TYPES = {
  READY: "CARROT_READY",
  SCORE_UPDATE: "CARROT_SCORE_UPDATE",
  END: "CARROT_END_MINIGAME",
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

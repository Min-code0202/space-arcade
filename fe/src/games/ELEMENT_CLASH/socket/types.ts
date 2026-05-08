// BE ELEMENT_* 이벤트 페이로드 타입.
// minigameSync 공통 라이프사이클(scheduledStartAt 동기화)을 따른다.

export interface ScoreUpdateMinigamePayload {
  score: number;
  combo: number;
  sentAt: string;
}

export interface EndMinigamePayload {
  score: number;
}

// MinigameStartCommon 호환 — serverNow / scheduledStartAt은 epoch ms로 정규화.
// BE는 ISO 문자열로 보내므로 ElementClashApp의 normalize에서 toEpochMs로 변환.
export interface StartMinigamePayload {
  matchId: string;
  serverNow: number;
  scheduledStartAt: number;
  seed: number;
  durationMs: number;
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

export const ELEMENT_EVENTS = {
  READY: "ELEMENT_READY",
  SCORE_UPDATE: "ELEMENT_SCORE_UPDATE",
  END: "ELEMENT_END_MINIGAME",
  START: "ELEMENT_START",
  RANK_UPDATE: "ELEMENT_RANKING_UPDATE",
  RANK_FINAL: "ELEMENT_FINAL_RANKING",
  ERROR: "ELEMENT_ERROR",
} as const;

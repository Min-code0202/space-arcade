// ─── Outbound (client → server) ───────────────────────────────────────────

export interface StompRequest<T = unknown> {
  eventType: RoomEventType;
  payload: T;
}

/** 서버 TypingSubmitRequest 와 동일 필드명 */
export interface WordResult {
  original: string;
  typed: string;
  elapsedMs: number;
}

export interface TypingSubmitPayload {
  score: number;
  accuracy: number;
  elapsedMs: number;
  combo: number;
  /** 단어별 original·typed 위치 일치 글자 수 합(서버 검증·랭킹 표시). */
  correctCharCount: number;
  results: WordResult[];
}

// ─── Inbound (server → client) ────────────────────────────────────────────

export interface StompResponse<T = unknown> {
  eventType: RoomEventType;
  payload: T;
}

export type RoomEventType =
  | "GAME_START"
  | "GAME_LOAD"
  | "GAME_INTERMEDIATE_RANK"
  | "GAME_END"
  | "TYPING_START"
  | "TYPING_END"
  | "TYPING_ROOM_CUMULATIVE"
  | "TYPING_SUBMIT"
  | "TYPING_RESULT";

// ─── TYPING_START payload (TypingStartResponse) ────────────────────────────

export interface TypingStartPayload {
  matchId: string;
  serverNow: number;
  scheduledStartAt: number;
  durationSeconds: number;
  roundNumber: number;
  totalRounds: number;
  words: string[];
}

// ─── TYPING_END payload (top-5 leaderboard) ───────────────────────────────

export interface TypingEndEntry {
  nickname: string;
  rank: number;
  score: number;
  elapsedMs: number;
  accuracy: number;
  /** 라운드별 최대 콤보(단어 연속 성공 스트릭). BE TypingEndResponse.combo */
  combo: number;
  /** BE: 제출 results 기준 맞힌 글자 수(사용자별). 없으면 accuracy 근사만 사용. */
  correctCharCount?: number;
}

export type TypingEndPayload = TypingEndEntry[];

// ─── TYPING_RESULT payload (private, per-user) ────────────────────────────

export interface TypingResultPayload {
  roundNumber: number;
  accuracy: number;
  elapsedMs: number;
  code?: string;
  score: number;
  combo?: number;
  correctCharCount?: number;
}

// ─── Error ────────────────────────────────────────────────────────────────

export interface SocketErrorPayload {
  message: string;
  code?: string;
}

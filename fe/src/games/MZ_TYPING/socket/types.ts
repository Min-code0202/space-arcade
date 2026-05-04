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
  /** 단어별 original·typed 위치 일치 글자 수 합 + HUD 키 입력 누적(글자). */
  correctCharCount: number;
  /** original === typed 인 단어 개수(랭킹·Words HUD). */
  matchedWordCount: number;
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
  /** BE: GO 직후 타이핑 시작 epoch ms — 없으면 FE가 scheduledStartAt+4s로 추정. */
  playStartsAtEpochMs?: number;
  /** BE: 플레이 종료 epoch ms(TYPING_END 타이밍과 동일) — 없으면 play 시작+duration. */
  playEndsAtEpochMs?: number;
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
  /** BE: original===typed 완료 단어 수(랭킹 맞힌 개수). */
  matchedWordCount?: number;
  /** 맞춘 글자 수 합(참고). */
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
  matchedWordCount?: number;
}

// ─── Error ────────────────────────────────────────────────────────────────

export interface SocketErrorPayload {
  message: string;
  code?: string;
}

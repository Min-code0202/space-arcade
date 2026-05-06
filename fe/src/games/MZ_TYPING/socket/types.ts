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
  /** 플레이한 라운드(다음 TYPING_START 이후 늦게 보내도 BE가 올바른 Redis 슬롯에 기록). */
  roundNumber: number;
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
  | "TYPING_ROUND_CLOSE"
  | "TYPING_END"
  | "TYPING_ROOM_CUMULATIVE"
  | "TYPING_SUBMIT"
  | "TYPING_RESULT";

// ─── TYPING_ROUND_CLOSE (서버 → 클라, playEnds 시각) ───────────────────────

/** 서버가 플레이 종료 시각에 브로드캐스트 — 클라는 즉시 TYPING_SUBMIT */
export interface TypingRoundClosePayload {
  roundNumber: number;
  playEndsAtEpochMs: number;
}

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

/** TYPING_END 리더보드 한 줄 — 맞춘 단어만 사용(시간·콤보·정확도 없음) */
export interface TypingEndEntry {
  nickname: string;
  rank: number;
  /** 맞춘 완전 일치 단어 수 (= 표시 점수) */
  matchedWordCount: number;
  /** 구버전 호환: 예전 BE가 내린 score와 동일 의미 */
  score: number;
}

export type TypingEndPayload = TypingEndEntry[];

// ─── TYPING_RESULT payload (private, per-user) ────────────────────────────

/** 개인 제출 회신 — 맞춘 단어 수 중심 */
export interface TypingResultPayload {
  roundNumber: number;
  matchedWordCount?: number;
}

// ─── Error ────────────────────────────────────────────────────────────────

export interface SocketErrorPayload {
  message: string;
  code?: string;
}

// ─── Outbound (client → server) ───────────────────────────────────────────

export interface StompRequest<T = unknown> {
  eventType: RoomEventType;
  payload: T;
}

export interface TypingSubmitPayload {
  text: string;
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
  | "TYPING_SUBMIT"
  | "TYPING_RESULT";

// ─── TYPING_START payload ──────────────────────────────────────────────────

export interface TimerDto {
  durationSeconds: number;
  serverNow: string;
  serverStartedAt: string;
}

export interface TypingStartPayload {
  roundNumber: number;
  totalRounds: number;
  sentenceId: number;
  sentence: string;
  allowPaste: boolean;
  timer: TimerDto;
}

// ─── TYPING_END payload (top-5 leaderboard) ───────────────────────────────

export interface TypingEndEntry {
  nickname: string;
  rank: number;
  score: number;
  elapsedMs: number;
  accuracy: number;
}

export type TypingEndPayload = TypingEndEntry[];

// ─── TYPING_RESULT payload (private, per-user) ────────────────────────────

export interface TypingResultPayload {
  roundNumber: number;
  accuracy: number;
  elapsedMs: number;
  code?: string;
  score: number;
}

// ─── Error ────────────────────────────────────────────────────────────────

export interface SocketErrorPayload {
  message: string;
  code?: string;
}

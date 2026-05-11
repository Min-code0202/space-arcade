export type Tool = "pencil" | "eraser" | "rect" | "circle" | "triangle";

export interface Prediction {
  className: string;
  prob: number;
}

export interface RoundResult {
  /** 출제된 정답 클래스 */
  target: string;
  /** softmax 확률 내림차순. 보통 Top-5만 노출 */
  predictions: Prediction[];
  /** 0~100 점수 (정수). 빈 캔버스 또는 인식 실패 시 0 */
  score: number;
  /** AI가 본 28×28 회색조 픽셀 (0~1). 결과 화면 미리보기용. 빈 캔버스 시 null */
  preview: Float32Array | null;
}

/** dev/통합 모드 모두 동일 형식. 랭킹창에 표시될 다른 플레이어 점수. */
export interface LiveParticipant {
  nickname: string;
  /** 누적 점수 (모든 라운드 합) */
  totalScore: number;
}

export type GamePhase =
  | { kind: "loading" }
  | { kind: "intro" }
  | { kind: "round"; index: number; target: string; startedAt: number }
  | { kind: "round-result"; index: number; result: RoundResult }
  | { kind: "final" };

// ────────────────────────────────────────────────────────────────────────────
// BE 페이로드 타입 — DRAWING_START / DRAWING_ROUND_CLOSE / DRAWING_ROUND_RANK / DRAWING_END.
// MinigameStartCommon (matchId, serverNow, scheduledStartAt)을 확장.
// ────────────────────────────────────────────────────────────────────────────

export interface DrawingStartPayload {
  matchId: string;
  serverNow: number;
  scheduledStartAt: number;
  playStartsAtEpochMs: number;
  playEndsAtEpochMs: number;
  durationSeconds: number;
  roundNumber: number;
  totalRounds: number;
  /** 영문 클래스명. FE에서 KO 매핑 — 이모지는 노출 X (따라 그리기 방지). */
  target: string;
}

export interface DrawingRoundClosePayload {
  roundNumber: number;
  playEndsAtEpochMs: number;
}

/** 라운드 랭킹/최종 랭킹 한 행. BE DrawingRoundRankEntry와 1:1. */
export interface DrawingRankEntry {
  nickname: string;
  rank: number;
  /** 이번 라운드 점수 (0~100) */
  roundScore: number;
  /** 1~roundNumber 누적 점수 */
  totalScore: number;
}

export interface DrawingRoundRankPayload {
  roundNumber: number;
  leaderboard: DrawingRankEntry[];
}

export interface DrawingEndPayload {
  /** 최종 누적 랭킹 (5라운드 합). 마지막 ROUND_RANK과 동일 데이터. */
  leaderboard: DrawingRankEntry[];
}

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
  /** 0~100 점수 (소수점 1자리). 빈 캔버스 또는 인식 실패 시 0 */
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

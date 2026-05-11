/**
 * drill-down 내부에서만 쓰는 타입 정의.
 * 외부로는 ShellAdapter.tsx의 GameModuleProps만 노출.
 */

/** 블록 종류. 색·내구도·효과는 constants에서 정의. */
export type BlockType =
  | "EMPTY"
  | "DIRT"
  | "SAND"       // 연쇄 전용 — 4방향 동종 클러스터 BFS로 한꺼번에 사라짐
  | "ROCK"
  | "MINERAL"
  | "BOMB"
  | "HARD"
  | "MAGMA"
  | "BEDROCK";   // 절대 파괴 불가 — 우회 강제

/** 그리드 한 칸. tapCount는 현재까지 누적된 굴착 입력 수(파괴 시 0). */
export interface Cell {
  type: BlockType;
  tapCount: number;
}

/**
 * 큰 단위 게임 상태.
 * - IDLE: matchInfo 도착 전
 * - COUNTDOWN: 3,2,1 카운트
 * - PLAYING: 60초 플레이
 * - ENDED: 시간 만료
 */
export type GamePhase = "IDLE" | "COUNTDOWN" | "PLAYING" | "ENDED";

/** 키 입력 매핑(A/D 이동, S 굴착). */
export interface InputState {
  left: boolean;
  right: boolean;
  drill: boolean;
}

/** 외부 onResult로 보고할 결과. */
export interface DrillDownResult {
  /** 도달 최종 깊이(m). 점수 산정 기준. */
  finalDepth: number;
  /** 광물 보너스 깊이 합(+5m * 개수). */
  mineralBonusDepth: number;
  /** 60초 만료 시 항상 true. 향후 즉사 함정 추가 시 false 가능. */
  reachedTimeLimit: boolean;
  /** 최종 점수 = finalDepth + mineralBonusDepth */
  score: number;
}

/** 게임 중 외부 방송용 이벤트(서버 진행도 보고에 사용). */
export type DrillDownEvent =
  | { type: "depth-progress"; depth: number; elapsedSec: number }
  | { type: "finished"; result: DrillDownResult };

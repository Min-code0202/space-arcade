/**
 * bullet-dodge 내부에서만 쓰는 타입 정의.
 *
 * 공통팀이 외부 인터페이스(MiniGame, GameResult 등)를 만들면,
 * 그쪽 타입을 import해서 이 내부 타입을 거기에 매핑한다.
 * 이 파일의 타입은 게임 바깥으로 export하지 않는 것이 원칙.
 */

/** 2D 좌표/벡터. 단순 구조로 JSON 직렬화 자유. */
export interface Vec2 {
  x: number;
  y: number;
}

/**
 * 큰 단위의 게임 상태. UI 분기와 루프 제어에 사용.
 *
 * - IDLE: 아직 시작 전
 * - COUNTDOWN: 3, 2, 1 카운트 중
 * - PLAYING: 실제 플레이 중
 * - CLEARED: 시간 끝까지 생존 (최대 점수)
 * - DEAD: 총알에 맞아서 종료
 */
export type GamePhase = 'IDLE' | 'COUNTDOWN' | 'PLAYING' | 'CLEARED' | 'DEAD';

/** 입력 시스템이 매 틱 노출하는 현재 눌림 상태. */
export interface InputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

/**
 * 게임이 끝났을 때 외부로 보고할 결과.
 *
 * 공통팀의 GameResult 스키마가 확정되면, 어댑터에서 이 객체를
 * 공통 포맷으로 변환한다. 지금은 bullet-dodge에 필요한 정보만 담는다.
 */
export interface BulletDodgeResult {
  /** true면 60초 생존 성공, false면 중간에 사망. */
  cleared: boolean;
  /** 생존 시간(초). 소수점 포함. */
  survivalTimeSec: number;
  /** 도달한 최대 페이즈 (1~6). */
  maxPhase: number;
  /**
   * 점수. 생존 시간 기반의 단순한 공식.
   * 공통팀이 점수 계산 규칙을 내려주면 그때 재조정.
   */
  score: number;
}

/**
 * 게임 중 외부에 방송하는 이벤트.
 * 페이즈 업, 사망 등 "다른 플레이어에게 알릴 가치가 있는" 순간들.
 * 싱글플레이에서는 UI 효과용, 멀티플레이에서는 서버로 전송됨.
 */
export type BulletDodgeEvent =
  | { type: 'phase-up'; phase: number; elapsedSec: number }
  | { type: 'died'; survivalTimeSec: number }
  | { type: 'cleared'; survivalTimeSec: number };
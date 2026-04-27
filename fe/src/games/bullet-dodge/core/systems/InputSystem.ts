import type { InputState } from '../types';

/**
 * 키보드 입력을 받아 현재 눌림 상태(InputState)를 노출한다.
 *
 * [설계 포인트]
 * - 기존 HTML 프로토타입은 window에 전역 리스너를 달았다.
 *   게임 인스턴스가 여러 번 생성/파괴될 수 있는 React 환경에서는
 *   리스너 누수로 이어지므로, 생성자에서 붙이고 dispose에서 뗀다.
 * - Set으로 관리해서 동시 입력(대각선 이동) 자연스럽게 지원.
 * - KeyboardEvent.code를 사용. 한영 전환이나 키 레이아웃에 영향받지 않음.
 *   (KeyW는 물리 위치, "w"는 입력된 문자 — 게임에선 code가 맞음)
 */
export class InputSystem {
  private readonly pressedCodes = new Set<string>();
  private readonly target: Window & typeof globalThis;

  constructor(target: Window & typeof globalThis = window) {
    this.target = target;
    this.target.addEventListener('keydown', this.handleKeyDown);
    this.target.addEventListener('keyup', this.handleKeyUp);
    this.target.addEventListener('blur', this.handleBlur);
  }

  /**
   * 현재 프레임의 입력 상태를 스냅샷으로 반환.
   * 매 프레임 호출되므로 매번 객체를 새로 만드는 건 약간의 GC 부담이 있지만,
   * 불변 값으로 전달하는 게 버그 추적에 유리하므로 이 트레이드오프를 선택.
   */
  getState(): InputState {
    return {
      up:    this.pressedCodes.has('ArrowUp')    || this.pressedCodes.has('KeyW'),
      down:  this.pressedCodes.has('ArrowDown')  || this.pressedCodes.has('KeyS'),
      left:  this.pressedCodes.has('ArrowLeft')  || this.pressedCodes.has('KeyA'),
      right: this.pressedCodes.has('ArrowRight') || this.pressedCodes.has('KeyD'),
    };
  }

  /** 게임 종료 시 반드시 호출. 리스너 제거하지 않으면 메모리 누수. */
  dispose(): void {
    this.target.removeEventListener('keydown', this.handleKeyDown);
    this.target.removeEventListener('keyup', this.handleKeyUp);
    this.target.removeEventListener('blur', this.handleBlur);
    this.pressedCodes.clear();
  }

  // 화살표 함수로 바인딩을 고정 → 클래스 인스턴스에 종속되게.
  // 이렇게 안 하면 removeEventListener가 동작하지 않는다 (새 함수로 인식).
  private handleKeyDown = (e: KeyboardEvent): void => {
    this.pressedCodes.add(e.code);
    // 방향키가 페이지 스크롤을 유발하지 않도록 차단.
    // (게임 캔버스가 긴 페이지 안에 있을 때 필요)
    if (this.isGameKey(e.code)) {
      e.preventDefault();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.pressedCodes.delete(e.code);
  };

  /**
   * 창 포커스를 잃으면 모든 키를 뗀 것으로 처리.
   * 없으면: Alt+Tab으로 창을 바꿨다가 돌아올 때 캐릭터가 혼자 계속 움직이는 버그 발생.
   */
  private handleBlur = (): void => {
    this.pressedCodes.clear();
  };

  private isGameKey(code: string): boolean {
    return (
      code === 'ArrowUp'   || code === 'ArrowDown'  ||
      code === 'ArrowLeft' || code === 'ArrowRight' ||
      code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD'
    );
  }
}
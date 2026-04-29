import type { RuneKey } from '../types';

/**
 * 키보드 입력 → 룬 이벤트 큐.
 *
 * BULLET_DODGE의 InputSystem과 다른 점:
 *   - 이쪽은 "현재 누림 상태"가 아니라 "방금 누른 키" 이벤트가 필요하다.
 *     이동 게임이 아니라 시퀀스 입력이므로 한 번 누름 = 한 번 처리.
 *   - keydown 이벤트가 들어올 때마다 큐에 push, 게임 tick에서 consumeEvents()로 비운다.
 *   - e.repeat 는 무시 — 누르고 있어도 자동 반복 입력 X.
 *
 * KeyboardEvent.code 사용: 한영 전환/키 레이아웃 영향 X.
 */

const KEY_MAP: Readonly<Record<string, RuneKey>> = {
  KeyD: 'D',
  KeyF: 'F',
  KeyJ: 'J',
  KeyK: 'K',
};

export class RuneInputSystem {
  private readonly queue: RuneKey[] = [];
  private readonly target: Window & typeof globalThis;

  constructor(target: Window & typeof globalThis = window) {
    this.target = target;
    this.target.addEventListener('keydown', this.handleKeyDown);
    this.target.addEventListener('blur', this.handleBlur);
  }

  /** 누적된 룬 이벤트를 모두 꺼내고 큐를 비운다. 게임 tick에서 매 프레임 호출. */
  consumeEvents(): RuneKey[] {
    if (this.queue.length === 0) return [];
    const events = [...this.queue];
    this.queue.length = 0;
    return events;
  }

  /** 게임 종료 시 반드시 호출. 리스너 제거 안 하면 메모리 누수. */
  dispose(): void {
    this.target.removeEventListener('keydown', this.handleKeyDown);
    this.target.removeEventListener('blur', this.handleBlur);
    this.queue.length = 0;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    const rune = KEY_MAP[e.code];
    if (!rune) return;
    e.preventDefault();
    this.queue.push(rune);
  };

  /** 창 포커스를 잃으면 큐 비움 — Alt+Tab 후 잔여 입력 방지. */
  private handleBlur = (): void => {
    this.queue.length = 0;
  };
}

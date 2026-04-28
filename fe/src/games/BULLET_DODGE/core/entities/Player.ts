import { PLAYER_RADIUS, PLAYER_SPEED_PER_SEC, WORLD_HEIGHT, WORLD_WIDTH } from '../constants';
import type { InputState, Vec2 } from '../types';

/**
 * 플레이어 엔티티.
 *
 * 가이드라인 5번(가독성) 준수를 위해 상태와 이동 로직을 한 클래스에 묶되,
 * 렌더링 관련 코드는 일절 포함하지 않는다. 렌더러가 position과 radius를
 * 읽어서 그리는 구조.
 */
export class Player {
  position: Vec2;
  readonly radius: number = PLAYER_RADIUS;

  constructor(start: Vec2) {
    // 외부에서 전달된 객체를 그대로 참조하면 의도치 않은 공유 변이가 발생할 수 있어
    // 복사해서 소유한다.
    this.position = { x: start.x, y: start.y };
  }

  /**
   * 입력 상태와 deltaTime에 따라 위치를 갱신.
   * 대각선 이동도 속도가 일정하도록 정규화한다.
   */
  update(input: InputState, dt: number): void {
    let dx = 0;
    let dy = 0;
    if (input.left) dx -= 1;
    if (input.right) dx += 1;
    if (input.up) dy -= 1;
    if (input.down) dy += 1;

    // 대각선 보정: (1,1) 방향은 길이가 √2이므로 그대로 쓰면 대각선이 더 빠름.
    // 벡터 길이로 나눠서 단위벡터로 만든 뒤 속도를 곱한다.
    const length = Math.hypot(dx, dy);
    if (length > 0) {
      const move = PLAYER_SPEED_PER_SEC * dt;
      this.position.x += (dx / length) * move;
      this.position.y += (dy / length) * move;
    }

    // 월드 경계 클램핑. 반지름만큼 안쪽으로 제한해서 캐릭터가 벽을 뚫지 않도록.
    this.position.x = clamp(this.position.x, this.radius, WORLD_WIDTH - this.radius);
    this.position.y = clamp(this.position.y, this.radius, WORLD_HEIGHT - this.radius);
  }
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}
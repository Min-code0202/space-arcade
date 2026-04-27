import { BULLET_RADIUS, DESPAWN_MARGIN, WORLD_HEIGHT, WORLD_WIDTH } from '../constants';
import type { Vec2 } from '../types';

/**
 * 총알 엔티티.
 *
 * [설계 선택]
 * 클래스로 만들되 필드를 최소한으로 유지. 총알 수가 수백 개까지 늘어날 수 있으므로
 * 속성 추가 시 메모리 영향을 염두에 둘 것.
 *
 * 속도는 초당(per second) 단위로 저장한다. 이동 계산은 velocity * dt.
 */
export class Bullet {
  position: Vec2;
  /** 초당 이동 속도 벡터(px/s). */
  velocity: Vec2;
  readonly radius: number = BULLET_RADIUS;

  constructor(position: Vec2, velocity: Vec2) {
    this.position = { x: position.x, y: position.y };
    this.velocity = { x: velocity.x, y: velocity.y };
  }

  /** deltaTime만큼 위치 전진. */
  update(dt: number): void {
    this.position.x += this.velocity.x * dt;
    this.position.y += this.velocity.y * dt;
  }

  /**
   * 화면 밖으로 충분히 벗어났는지 판정. true면 제거 대상.
   * 경계 바로 옆에서 오차로 튀어나오는 경우를 막으려 약간의 여유(DESPAWN_MARGIN) 둠.
   */
  isOutOfBounds(): boolean {
    return (
      this.position.x < -DESPAWN_MARGIN ||
      this.position.x > WORLD_WIDTH + DESPAWN_MARGIN ||
      this.position.y < -DESPAWN_MARGIN ||
      this.position.y > WORLD_HEIGHT + DESPAWN_MARGIN
    );
  }
}
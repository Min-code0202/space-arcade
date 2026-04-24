import type { Bullet } from '../entities/Bullet';
import type { Player } from '../entities/Player';

/**
 * 충돌 판정 시스템.
 *
 * [설계 포인트]
 * 플레이어도 총알도 원으로 근사하므로 원-원 충돌 판정.
 * 판정 공식: 두 중심의 거리가 반지름의 합보다 작으면 충돌.
 *
 * [최적화 노트]
 * Math.hypot 대신 거리의 제곱을 비교한다. 루트 연산이 생략되어
 * 총알 100개 × 60fps = 6000회/초 호출에서 유의미한 절약.
 *
 * 총알이 수천 개로 늘어나면 공간 분할(quadtree 등)을 고려해야 하지만,
 * 이 게임의 스케일에서는 선형 탐색으로 충분하다.
 *
 * [상태 없음]
 * 이 시스템은 상태를 갖지 않는다. 매 틱 독립적으로 판정만 수행.
 * 정적 메서드로 해도 되지만, 추후 "히트박스 크기 증감 아이템" 같은
 * 상태가 생길 가능성을 열어두기 위해 인스턴스 메서드로 유지.
 */
export class CollisionSystem {
  /**
   * 플레이어와 닿은 총알이 하나라도 있으면 true.
   * @returns 충돌 여부
   */
  checkPlayerHit(player: Player, bullets: readonly Bullet[]): boolean {
    const px = player.position.x;
    const py = player.position.y;

    for (const b of bullets) {
      const dx = px - b.position.x;
      const dy = py - b.position.y;
      const rSum = player.radius + b.radius;
      // 거리² < 반지름합² ≡ 거리 < 반지름합
      if (dx * dx + dy * dy < rSum * rSum) {
        return true;
      }
    }
    return false;
  }
}
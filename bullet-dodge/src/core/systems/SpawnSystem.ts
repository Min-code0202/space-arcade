import { Bullet } from '../entities/Bullet';
import type { Player } from '../entities/Player';
import {
  BULLET_ANGLE_JITTER,
  BULLET_BASE_SPEED_PER_SEC,
  BULLET_SPEED_INCREMENT_PER_PHASE,
  SPAWN_OFFSCREEN_MARGIN,
  SPAWN_RATE_INCREMENT_PER_PHASE,
  SPAWN_RATE_PER_SEC_PHASE_1,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../constants';
import type { SeededRandom } from '../../utils/SeededRandom';

/**
 * 총알 생성을 담당하는 시스템.
 *
 * [결정론 보장]
 * - Date.now()나 Math.random()을 직접 호출하지 않는다.
 * - 시간 판정은 "게임 내 누적 시간(elapsedSec)" 기준.
 * - 모든 난수는 주입된 SeededRandom을 경유.
 *
 * 결과적으로 같은 seed + 같은 페이즈 시퀀스 → 항상 동일한 총알 패턴.
 *
 * [스폰 레이트]
 * phase 1: 초당 1.5개
 * phase 2: 초당 2.5개
 * phase 3: 초당 3.5개
 * ...
 * 페이즈당 +1개/s. constants.ts에서 튜닝.
 */
export class SpawnSystem {
  private readonly rng: SeededRandom;
  /** 마지막으로 스폰한 시점(초). 다음 스폰 타이밍 계산용. */
  private lastSpawnSec = 0;

  constructor(rng: SeededRandom) {
    this.rng = rng;
  }

  /**
   * 현재 시점에 스폰해야 할 총알들을 반환.
   *
   * "틱당 한 발"이 아니라 "누적 시간 기반"으로 계산하는 이유:
   * - 프레임 드랍으로 틱이 밀려도 총량이 보정된다.
   *   예: 1프레임이 0.3초 길어졌다면 그 사이에 여러 발이 한꺼번에 나감.
   * - 이게 deltaTime 기반 시뮬레이션의 공정성 보장 방법.
   *
   * @param elapsedSec 게임 시작 후 경과 시간(초)
   * @param phase 현재 페이즈 (1 이상)
   * @param player 플레이어 (총알의 목표 지점)
   */
  update(elapsedSec: number, phase: number, player: Player): Bullet[] {
    const spawned: Bullet[] = [];

    const spawnRate = this.computeSpawnRate(phase); // 초당 스폰 수
    const spawnInterval = 1 / spawnRate;            // 한 발당 시간 간격(초)

    // while로 돌려서 프레임이 밀린 경우에도 여러 발을 한 번에 따라잡게.
    while (elapsedSec - this.lastSpawnSec >= spawnInterval) {
      this.lastSpawnSec += spawnInterval;
      spawned.push(this.createBullet(phase, player));
    }

    return spawned;
  }

  private computeSpawnRate(phase: number): number {
    // phase 1 → SPAWN_RATE_PER_SEC_PHASE_1 (기본 1.5)
    // phase N → 기본 + (N-1) * 증가분
    return SPAWN_RATE_PER_SEC_PHASE_1 + (phase - 1) * SPAWN_RATE_INCREMENT_PER_PHASE;
  }

  /**
   * 화면 바깥 랜덤 위치에서 플레이어 방향으로 발사.
   * 각도에 약간의 jitter를 주어 "피할 수 있지만 긴장감 있게" 만든다.
   */
  private createBullet(phase: number, player: Player): Bullet {
    // 1. 어느 변에서 나올지 (0:위, 1:아래, 2:왼쪽, 3:오른쪽)
    const side = this.rng.nextInt(4);
    let x: number, y: number;
    if (side === 0) {
      x = this.rng.nextRange(0, WORLD_WIDTH);
      y = -SPAWN_OFFSCREEN_MARGIN;
    } else if (side === 1) {
      x = this.rng.nextRange(0, WORLD_WIDTH);
      y = WORLD_HEIGHT + SPAWN_OFFSCREEN_MARGIN;
    } else if (side === 2) {
      x = -SPAWN_OFFSCREEN_MARGIN;
      y = this.rng.nextRange(0, WORLD_HEIGHT);
    } else {
      x = WORLD_WIDTH + SPAWN_OFFSCREEN_MARGIN;
      y = this.rng.nextRange(0, WORLD_HEIGHT);
    }

    // 2. 플레이어를 향한 각도 + jitter
    const baseAngle = Math.atan2(player.position.y - y, player.position.x - x);
    const jitter = (this.rng.next() - 0.5) * 2 * BULLET_ANGLE_JITTER;
    const angle = baseAngle + jitter;

    // 3. 페이즈별 속도
    const speed = BULLET_BASE_SPEED_PER_SEC + (phase - 1) * BULLET_SPEED_INCREMENT_PER_PHASE;

    return new Bullet(
      { x, y },
      { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed },
    );
  }

  /** 게임 재시작 시 상태 초기화. */
  reset(): void {
    this.lastSpawnSec = 0;
  }
}
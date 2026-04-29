import { SeededRandom } from '../utils/SeededRandom';
import {
  RUNE_KEYS,
  SEQUENCE_LENGTH_BASE,
  SEQUENCE_LENGTH_MAX,
  SEQUENCE_LENGTH_STEP_DIVISOR,
} from './constants';
import type { RuneKey, SequenceSpec } from './types';

/**
 * 시드 기반 시퀀스 생성기.
 * 동일 시드 → 동일 시퀀스 흐름이 보장되어야 멀티플레이가 공정하다.
 *
 * 호출자가 next()를 부를 때마다 다음 시퀀스(+길이는 곡선 따라 증가)가 나온다.
 * peek(N)로 다음 N개를 미리 볼 수 있어 HUD 미리보기에 활용.
 */
export class SequenceGenerator {
  private readonly seed: number;
  private readonly rng: SeededRandom;
  private nextIndex = 0;

  constructor(seed: number) {
    this.seed = seed;
    this.rng = new SeededRandom(seed);
  }

  next(): SequenceSpec {
    const index = this.nextIndex++;
    return this.buildAt(index, this.rng);
  }

  /**
   * 현재 진행 위치 이후 N개를 미리 본다. 내부 RNG 상태는 변경되지 않는다.
   *
   * 별도 RNG 인스턴스를 같은 시드로 만들고 nextIndex 위치까지 빠르게 진행한 뒤
   * 거기서 N개를 만들어 반환. 길이가 그리 크지 않아 비용 미미.
   */
  peek(count: number): SequenceSpec[] {
    if (count <= 0) return [];
    const previewRng = new SeededRandom(this.seed);
    // 이미 소비한 인덱스만큼 RNG 진행
    for (let i = 0; i < this.nextIndex; i++) {
      const len = this.lengthAt(i);
      for (let r = 0; r < len; r++) previewRng.next();
    }
    const out: SequenceSpec[] = [];
    for (let i = 0; i < count; i++) {
      out.push(this.buildAt(this.nextIndex + i, previewRng));
    }
    return out;
  }

  private buildAt(index: number, rng: SeededRandom): SequenceSpec {
    const length = this.lengthAt(index);
    const runes: RuneKey[] = [];
    for (let i = 0; i < length; i++) {
      runes.push(RUNE_KEYS[rng.nextInt(RUNE_KEYS.length)]);
    }
    return { index, length, runes };
  }

  private lengthAt(index: number): number {
    return Math.min(
      SEQUENCE_LENGTH_BASE + Math.floor(index / SEQUENCE_LENGTH_STEP_DIVISOR),
      SEQUENCE_LENGTH_MAX,
    );
  }
}

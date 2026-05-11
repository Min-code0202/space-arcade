/**
 * Mulberry32 시드형 난수 생성기. 같은 seed → 같은 시퀀스.
 * BULLET_DODGE 등 다른 게임들과 동일 구현 — 공통 모듈화는 추후 과제.
 */
export class SeededRandom {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** 0 이상 1 미만 실수. */
  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** 0 이상 max 미만 정수. */
  nextInt(max: number): number {
    return Math.floor(this.next() * max);
  }

  /** min 이상 max 미만 실수. */
  nextRange(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /**
   * 가중치 객체에서 키 하나를 가중치 비례로 뽑음.
   * MapGenerator의 블록 분포 샘플링에 사용.
   */
  pickWeighted<K extends string>(weights: Partial<Record<K, number>>): K {
    const entries = Object.entries(weights) as Array<[K, number]>;
    const total = entries.reduce((s, [, w]) => s + w, 0);
    const r = this.next() * total;
    let acc = 0;
    for (const [key, w] of entries) {
      acc += w;
      if (r < acc) return key;
    }
    return entries[entries.length - 1][0];
  }
}

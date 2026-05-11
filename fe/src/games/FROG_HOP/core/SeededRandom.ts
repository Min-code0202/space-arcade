// ─────────────────────────────────────────────────────────────────────────────
// 서버 seed로 결정적 RNG 생성. 동일 seed → 동일 시퀀스 (멀티 동일 맵 보장).
// mulberry32: 빠르고 분포 균등. uint32 시드 → [0,1) float.
// ─────────────────────────────────────────────────────────────────────────────

export class SeededRandom {
  private state: number;

  constructor(seed: number) {
    // seed는 음수/0이어도 안전하게 uint32로 변환.
    this.state = (seed | 0) >>> 0 || 1;
  }

  // [0, 1)
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // [min, max] 정수
  nextInt(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  // [min, max) float
  nextFloat(min: number, max: number): number {
    return this.next() * (max - min) + min;
  }

  // 가중치 기반 선택. weights는 양의 정수/실수 배열.
  weightedPick<T>(items: readonly T[], weights: readonly number[]): T {
    if (items.length === 0) throw new Error("weightedPick: empty");
    const total = weights.reduce((s, w) => s + w, 0);
    let r = this.next() * total;
    for (let i = 0; i < items.length; i++) {
      r -= weights[i];
      if (r <= 0) return items[i];
    }
    return items[items.length - 1];
  }

  // ±1
  nextSign(): -1 | 1 {
    return this.next() < 0.5 ? -1 : 1;
  }
}

// XorShift32 — 시드 기반 결정론적 PRNG. 같은 시드 → 같은 시퀀스.
// 다른 본인 게임(DASH/HEX)도 동일 패턴 사용.
export class SeededRandom {
  private state: number

  constructor(seed: number) {
    // 0 시드 회피 — XorShift는 0에서 멈춤
    this.state = (seed | 0) || 1
  }

  /** [0, 1) 균등 분포 */
  next(): number {
    let x = this.state
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    this.state = x | 0
    return ((x >>> 0) / 0x100000000)
  }

  /** [min, max] 정수 (inclusive 양끝) */
  nextInt(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min
  }
}

/**
 * Mulberry32 알고리즘 기반 시드형 난수 생성기.
 *
 * 같은 seed → 항상 같은 난수 시퀀스.
 * 멀티플레이에서 모든 클라이언트가 동일한 탄막을 보도록 하기 위한 전제.
 *
 * 공통팀이 추후 표준 구현을 제공하면, 이 파일을 제거하고
 * 생성자 주입 방식으로 교체한다. 인터페이스(next/nextInt/nextRange)는
 * 대부분의 시드 RNG가 공유하는 형태라 교체 비용이 낮다.
 *
 * 주의: 암호학적 용도로 사용 금지. 게임 로직 전용.
 */
export class SeededRandom {
  private state: number;

  constructor(seed: number) {
    // 음수나 부동소수 시드가 들어와도 안전하도록 unsigned 32bit로 정규화
    this.state = seed >>> 0;
  }

  /** 0 이상 1 미만의 부동소수 난수. Math.random() 시그니처와 동일. */
  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** 0 이상 max 미만의 정수. */
  nextInt(max: number): number {
    return Math.floor(this.next() * max);
  }

  /** min 이상 max 미만의 실수. */
  nextRange(min: number, max: number): number {
    return min + this.next() * (max - min);
  }
}
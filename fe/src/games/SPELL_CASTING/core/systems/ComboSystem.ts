import { COMBO_CAP } from '../constants';

/**
 * 콤보 상태 관리.
 *
 * - hit(): 정답 입력 시 +1
 * - miss(): 오답 입력 시 0으로 리셋
 * - multiplier(): 현재 점수 배율. min(combo, COMBO_CAP). 단, 0콤보면 1배 (점수 0이 되지 않게).
 *
 * 첫 정답이 들어오면 combo=1 → multiplier 1배.
 * 5회 연속이면 combo=5 → multiplier 5배 (캡).
 * 그 이후 정답은 combo만 계속 올라가지만 배율은 캡에서 고정.
 * (maxCombo는 결과 화면용으로 별도 추적)
 */
export class ComboSystem {
  private combo = 0;
  private maxCombo = 0;

  current(): number {
    return this.combo;
  }

  max(): number {
    return this.maxCombo;
  }

  multiplier(): number {
    return Math.max(1, Math.min(this.combo, COMBO_CAP));
  }

  hit(): void {
    this.combo += 1;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
  }

  miss(): void {
    this.combo = 0;
  }

  /** 새로고침 재합류 시 combo/maxCombo 복원. */
  hydrate(combo: number, maxCombo: number): void {
    this.combo = Math.max(0, combo);
    this.maxCombo = Math.max(this.combo, Math.max(0, maxCombo));
  }
}

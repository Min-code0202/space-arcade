import { BASE_SCORE_PER_RUNE, SEQUENCE_COMPLETE_BONUS } from '../constants';

/**
 * 누적 점수와 완성 시퀀스 카운터 관리.
 *
 * 점수식: 정답 룬 1개 = BASE_SCORE_PER_RUNE × multiplier
 *        시퀀스 완성 = SEQUENCE_COMPLETE_BONUS × multiplier (별도 보너스)
 *
 * multiplier는 ComboSystem.multiplier() 결과를 외부에서 주입.
 */
export class ScoreSystem {
  private score = 0;
  private completedSequences = 0;

  current(): number {
    return this.score;
  }

  completed(): number {
    return this.completedSequences;
  }

  /** 새로고침 재합류 시 외부에서 복원된 점수/카운터 주입. */
  hydrate(score: number, completed: number): void {
    this.score = Math.max(0, score);
    this.completedSequences = Math.max(0, completed);
  }

  awardRune(multiplier: number): number {
    const gain = BASE_SCORE_PER_RUNE * multiplier;
    this.score += gain;
    return gain;
  }

  awardSequenceBonus(multiplier: number): number {
    const gain = SEQUENCE_COMPLETE_BONUS * multiplier;
    this.score += gain;
    this.completedSequences += 1;
    return gain;
  }
}

import { SCORE_RULES } from '../config/gameConfig';
import { getComboBonus, getNextCombo, resetCombo } from './combo';

export interface RabbitHitScoreResult {
  scoreDelta: number;
  nextCombo: number;
  bonus: number;
}

export interface FoxHitScoreResult {
  scoreDelta: number;
  nextCombo: number;
}

export function scoreRabbitHit(currentCombo: number): RabbitHitScoreResult {
  const nextCombo = getNextCombo(currentCombo);
  const bonus = getComboBonus(nextCombo);

  return {
    scoreDelta: SCORE_RULES.rabbitBase + bonus,
    nextCombo,
    bonus,
  };
}

export function scoreFoxHit(): FoxHitScoreResult {
  return {
    scoreDelta: SCORE_RULES.foxPenalty,
    nextCombo: resetCombo(),
  };
}

export function scoreRabbitMiss(): number {
  return SCORE_RULES.rabbitMiss;
}

import { getComboBonus, getNextCombo, resetCombo } from "./combo";

export interface RabbitHitScoreResult {
  scoreDelta: number;
  nextCombo: number;
  bonus: number;
}

export interface FoxHitScoreResult {
  scoreDelta: number;
  nextCombo: number;
}

export function scoreRabbitHit(
  currentCombo: number,
  rabbitBase: number,
  includeComboBonus = true,
): RabbitHitScoreResult {
  const nextCombo = getNextCombo(currentCombo);
  const bonus = includeComboBonus ? getComboBonus(nextCombo) : 0;

  return {
    scoreDelta: rabbitBase + bonus,
    nextCombo,
    bonus,
  };
}

export function scoreFoxHit(foxPenalty: number): FoxHitScoreResult {
  return {
    scoreDelta: foxPenalty,
    nextCombo: resetCombo(),
  };
}

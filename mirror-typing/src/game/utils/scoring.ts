import { GAME_CONFIG } from "../constants/gameConfig";
import type { ScoreBreakdown } from "../types";

export const clampRatio = (value: number): number => Math.max(0, Math.min(1, value));

export const calculateScoreGain = (remainingTimeRatio: number, baseScore: number, timeWeight: number): number => {
  const safeRatio = clampRatio(remainingTimeRatio);
  return baseScore + Math.round(safeRatio * timeWeight);
};

export const getComboMultiplier = (combo: number): number => {
  let multiplier = 1;
  for (const tier of GAME_CONFIG.comboTiers) {
    if (combo >= tier.min) multiplier = tier.multiplier;
  }
  return multiplier;
};

export const calculateScoreBreakdown = (remainingTimeRatio: number, combo: number): ScoreBreakdown => {
  const safe = clampRatio(remainingTimeRatio);
  const isPerfect = safe >= GAME_CONFIG.perfectThreshold;
  const qualifiesForTimeBonus = safe >= GAME_CONFIG.timeBonusThreshold;
  const base = GAME_CONFIG.scoreBase;
  const timeBonus = qualifiesForTimeBonus ? Math.round(safe * GAME_CONFIG.scoreTimeWeight) : 0;
  const perfectBonus = isPerfect ? GAME_CONFIG.perfectBonus : 0;
  const multiplier = getComboMultiplier(combo);
  const total = Math.round((base + timeBonus + perfectBonus) * multiplier);
  return { base, timeBonus, perfectBonus, multiplier, total, isPerfect };
};

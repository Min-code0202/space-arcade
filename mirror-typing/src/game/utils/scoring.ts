export const clampRatio = (value: number): number => Math.max(0, Math.min(1, value));

export const calculateScoreGain = (remainingTimeRatio: number, baseScore: number, timeWeight: number): number => {
  const safeRatio = clampRatio(remainingTimeRatio);
  return baseScore + Math.round(safeRatio * timeWeight);
};

export const isRound1 = (roundIdx: number): boolean => roundIdx === 0;

export const calculateHitGain = (roundIdx: number, correctStreak: number): { baseGain: number; gain: number } => {
  const baseGain = 10 + roundIdx * 2;
  let gain = baseGain;
  if (correctStreak >= 3) gain += 4;
  if (correctStreak > 0 && correctStreak % 5 === 0) gain += 8;
  return { baseGain, gain };
};

export const calculateClearBonus = (roundIdx: number, remainMs: number): number => Math.ceil(remainMs / 1000) * (4 + roundIdx);

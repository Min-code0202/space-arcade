// 도달 row 기준 흐름/악어 난이도 tier 조회.

import { DIFFICULTY_TIERS, type DifficultyTier } from "./constants";

export function getDifficulty(row: number): DifficultyTier {
  let tier = DIFFICULTY_TIERS[0];
  for (const t of DIFFICULTY_TIERS) {
    if (row >= t.fromRow) tier = t;
  }
  return tier;
}

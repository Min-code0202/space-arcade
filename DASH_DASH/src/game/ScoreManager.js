import { SCORE, COMBO_MILESTONES } from './constants.js';

export function createScore(totalObstacles) {
  return {
    coinScore:     0,
    combo:         0,
    maxCombo:      0,
    missCount:     0,
    totalObstacles,
    milestoneHit:  new Set(),   // 이번 런에서 달성한 milestone combo 값들 (재진입 방지)
  };
}

// 새로 도달한 milestone 있으면 { combo, bonus, label } 반환, 없으면 null
export function onObstaclePassed(score) {
  const prev = score.combo;
  score.combo++;
  if (score.combo > score.maxCombo) score.maxCombo = score.combo;

  for (const m of COMBO_MILESTONES) {
    if (prev < m.combo && score.combo >= m.combo && !score.milestoneHit.has(m.combo)) {
      score.milestoneHit.add(m.combo);
      score.coinScore += m.bonus;
      return { combo: m.combo, bonus: m.bonus, label: m.label };
    }
  }
  return null;
}

export function onCoinCollected(score) {
  const mult = getMultiplier(score.combo, score.totalObstacles);
  score.coinScore += Math.floor(SCORE.COIN_BASE * mult);
}

export function onHit(score) {
  score.missCount++;
  score.combo = 0;
}

function getMultiplier(combo, N) {
  if (combo <= N * 0.2) return 1.2;
  if (combo <= N * 0.5) return 1.5;
  return 2.0;
}

export function toPayload(score, seed, roomId, userId, reason = 'cleared') {
  return {
    roomId,
    userId,
    seed,
    missCount:  score.missCount,
    coinScore:  score.coinScore,
    maxCombo:   score.maxCombo,
    reason,
    finishedAt: Date.now(),
  };
}

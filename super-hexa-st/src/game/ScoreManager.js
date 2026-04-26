import { SCORE, COMBO_MILESTONES } from './constants.js';

export function createScore(totalWalls) {
  return {
    totalWalls,
    passedWalls:    0,
    combo:          0,
    maxCombo:       0,
    missCount:      0,
    coinScore:      0,
    closeCallCount: 0,        // 통계 — 페이로드엔 포함 안 하지만 디버깅/플레이감 지표
    milestoneHit:   new Set(), // 이번 런에서 도달한 milestone combo 값들 (재진입 방지)
  };
}

// isCloseCall=true 일 때 combo +2, score +CLOSE_CALL_BONUS 추가
// 새로 도달한 milestone 있으면 { combo, bonus, label } 반환, 없으면 null
export function onWallPassed(s, isCloseCall = false) {
  const prevCombo = s.combo;
  s.passedWalls += 1;
  if (isCloseCall) {
    s.combo          += SCORE.CLOSE_CALL_COMBO;
    s.coinScore      += SCORE.PASS_POINTS + SCORE.CLOSE_CALL_BONUS;
    s.closeCallCount += 1;
  } else {
    s.combo     += 1;
    s.coinScore += SCORE.PASS_POINTS;
  }
  if (s.combo > s.maxCombo) s.maxCombo = s.combo;

  // 마일스톤 체크 — 이번 턴에 새롭게 도달(통과)한 첫 milestone 만 발동
  for (const m of COMBO_MILESTONES) {
    if (prevCombo < m.combo && s.combo >= m.combo && !s.milestoneHit.has(m.combo)) {
      s.milestoneHit.add(m.combo);
      s.coinScore += m.bonus;
      return { combo: m.combo, bonus: m.bonus, label: m.label };
    }
  }
  return null;
}

export function onHit(s) {
  s.missCount += 1;
  s.combo     = 0;
}

export function toPayload(s, seed, roomId, userId, reason) {
  return {
    roomId, userId, seed,
    missCount:      s.missCount,
    coinScore:      s.coinScore,
    maxCombo:       s.maxCombo,
    closeCallCount: s.closeCallCount,     // 클라 표시용 (서버는 무시 가능)
    finishedAt:     Date.now(),
    reason:         reason ?? 'timeout',
  };
}

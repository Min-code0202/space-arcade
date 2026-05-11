/**
 * AI 확신도 → 점수 변환.
 *
 * 기획안:
 *   확신도 × 100, 단 80% 이상이면 100점으로 보정.
 *   0.0~100.0 (소수점 1자리).
 */
export function probToScore(probOfTarget: number): number {
  if (probOfTarget >= 0.8) return 100;
  const raw = probOfTarget * 100;
  return Math.round(raw * 10) / 10;
}

/**
 * AI 확신도 → 점수 변환.
 *
 * 캡 없이 정확도(0~1) × 100을 정수로 반올림.
 * 라운드 동안 정답 클래스의 max 확률에 적용 — 더 잘 그릴수록 점수 갱신.
 */
export function probToScore(probOfTarget: number): number {
  return Math.round(probOfTarget * 100);
}

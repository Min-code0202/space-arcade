import type { VisibleDurationRamp } from '../types/game';

export function rampVisibleDurationMs(
  tiers: VisibleDurationRamp,
  elapsedMs: number,
): number {
  for (const tier of tiers) {
    if (elapsedMs < tier.untilMs) {
      return tier.durationMs;
    }
  }
  return tiers[tiers.length - 1]?.durationMs ?? 1_000;
}

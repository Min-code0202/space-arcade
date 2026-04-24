import type { GamePhase } from '../types';

interface HudTimerProps {
  phase: GamePhase;
  remainingMs: number;
}

/**
 * 상단 HUD
 *   - 현재 단계 (암기 중 / 입력 중)
 *   - 남은 시간 (초 단위, 소수점 없이)
 *
 * 남은 5초 이하일 때 wm-hud--urgent 클래스로 빨간 펄스 효과
 */
export function HudTimer({ phase, remainingMs }: HudTimerProps) {
  const seconds = Math.ceil(remainingMs / 1000);
  const isUrgent = seconds <= 5 && phase !== 'DONE';

  const label =
    phase === 'MEMORIZE' ? '암기 중' : phase === 'INPUT' ? '입력 중' : '종료';

  return (
    <div className={`wm-hud ${isUrgent ? 'wm-hud--urgent' : ''}`}>
      <span className="wm-hud__phase">{label}</span>
      <span className="wm-hud__timer">{seconds}s</span>
    </div>
  );
}
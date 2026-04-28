import {
  FONT_DISPLAY, SHADOW_TEXT,
  PHASE_LABEL, phaseKey, pixelBorder,
  cx, cy, fsize,
} from './tokens.js';

// ── 다음 페이즈 예고 (≤0.8s 남았을 때 상단 배너) ────
export function PhaseUpcomingBanner({ phaseUpcoming, victoryActive, countdownActive }) {
  if (!phaseUpcoming || victoryActive || countdownActive) return null;
  const color = phaseKey(phaseUpcoming.name);

  return (
    <div style={{
      position: 'absolute', top: cy(78), left: '50%',
      transform: 'translateX(-50%)',
      fontFamily: FONT_DISPLAY, fontSize: fsize(12),
      letterSpacing: 6, color,
      background: 'rgba(5,8,14,0.86)',
      padding: `${cy(6)} ${cx(18)}`,
      textTransform: 'uppercase', textShadow: SHADOW_TEXT,
      animation: 'hudFadeIn 0.18s linear forwards',
      zIndex: 15,
      ...pixelBorder(color, 2),
    }}>
      ▸ 다음: {PHASE_LABEL[phaseUpcoming.name] ?? phaseUpcoming.name}
    </div>
  );
}

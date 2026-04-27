import { useState, useEffect, useRef } from 'react';
import {
  FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT, SHADOW_OUTLINE,
  PHASE_LABEL, PHASE_HINT, phaseKey, pixelBorder, fsize,
} from './tokens.js';

// ── 페이즈 전환 고지 — 상단 얇은 배너 ──────────────
// 피드백: 중앙에 크게 뜨면 장애물이 안 보임 → 상단 edge 에 컴팩트하게 0.9s
export function PhaseAnnounce({ phaseChanged, victoryActive }) {
  const [announce, setAnnounce] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!phaseChanged) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAnnounce(phaseChanged);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setAnnounce(null), 1400);
  }, [phaseChanged]);

  if (!announce || victoryActive) return null;
  const color = phaseKey(announce);

  return (
    <div style={{
      position: 'absolute', top: 70, left: '50%',
      transform: 'translateX(-50%)',
      display: 'flex', alignItems: 'center', gap: 12,
      background: 'rgba(5,8,14,0.92)',
      padding: '8px 22px',
      animation: 'hudFadeInOut 1.4s linear forwards',
      zIndex: 20,
      pointerEvents: 'none',
      ...pixelBorder(color, 2),
    }}>
      <span style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(10),
        letterSpacing: 3, color: '#8ab0c8',
        textShadow: SHADOW_TEXT, whiteSpace: 'nowrap',
      }}>
        ✦ 비트 체인지
      </span>
      <span style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(20),
        fontWeight: 900, letterSpacing: 2, color,
        textShadow: SHADOW_OUTLINE, whiteSpace: 'nowrap',
      }}>
        {PHASE_LABEL[announce] ?? announce}
      </span>
      <span style={{
        fontFamily: FONT_NUMERIC, fontSize: fsize(11),
        color: '#8aa8c0', letterSpacing: 0.5,
        textShadow: SHADOW_TEXT, whiteSpace: 'nowrap',
      }}>
        {PHASE_HINT[announce]}
      </span>
    </div>
  );
}

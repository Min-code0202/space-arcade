import { useState, useEffect, useRef } from 'react';
import {
  FONT_DISPLAY, SHADOW_TEXT, SHADOW_OUTLINE,
  PHASE_LABEL, phaseKey, pixelBorder, fsize,
} from './tokens.js';

// 페이즈 전환 고지 — 상단 슬림 배너 1.4s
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
      position: 'absolute', top: 68, left: '50%',
      transform: 'translateX(-50%)',
      display: 'flex', alignItems: 'center', gap: 10,
      background: 'rgba(10,6,2,0.92)',
      padding: '6px 18px',
      zIndex: 20,
      pointerEvents: 'none',
      animation: 'hudFadeInOut 1.4s linear forwards',
      ...pixelBorder(color, 2),
    }}>
      <span style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(10),
        letterSpacing: 4, color: '#c8a050',
        textTransform: 'uppercase', textShadow: SHADOW_TEXT,
        whiteSpace: 'nowrap',
      }}>
        ✦ Phase
      </span>
      <span style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(20),
        fontWeight: 900, letterSpacing: 3, color,
        textTransform: 'uppercase', textShadow: SHADOW_OUTLINE,
        whiteSpace: 'nowrap',
      }}>
        {PHASE_LABEL[announce] ?? announce}
      </span>
    </div>
  );
}

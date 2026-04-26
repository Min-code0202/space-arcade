import { useState, useEffect, useRef } from 'react';
import {
  FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT, SHADOW_OUTLINE,
  PHASE_LABEL, phaseKey, pixelBorder, fsize,
} from './tokens.js';

// 페이즈 퍼펙트 팝업 — miss 0 으로 다음 페이즈 진입 시
export function PhaseClearPopup({ phaseClearEvent }) {
  const [show, setShow] = useState(null);
  const timerRef    = useRef(null);
  const prevTickRef = useRef(0);

  useEffect(() => {
    if (!phaseClearEvent) return;
    if (phaseClearEvent.tick === prevTickRef.current) return;
    prevTickRef.current = phaseClearEvent.tick;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShow(phaseClearEvent);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setShow(null), 1800);
  }, [phaseClearEvent]);

  if (!show) return null;
  const color = phaseKey(show.phase);

  return (
    <div key={show.tick} style={{
      position: 'absolute', top: '48%', left: '50%',
      transform: 'translate(-50%, -50%)',
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      gap: 6,
      animation: 'milestonePop 1.8s ease-out forwards',
      zIndex: 27, pointerEvents: 'none',
    }}>
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(11),
        letterSpacing: 5, color: '#c8a050',
        textShadow: SHADOW_TEXT,
      }}>
        ✦ 페이즈 퍼펙트 ✦
      </div>
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(26),
        fontWeight: 900, letterSpacing: 3, color,
        background: 'rgba(10,6,2,0.92)',
        padding: '8px 22px',
        textShadow: SHADOW_OUTLINE,
        minWidth: 260, textAlign: 'center',
        whiteSpace: 'nowrap',
        ...pixelBorder(color, 2),
      }}>
        {PHASE_LABEL[show.phase] ?? show.phase} 무피격 통과
      </div>
      <div style={{
        fontFamily: FONT_NUMERIC, fontSize: fsize(16),
        color: '#ffe080', letterSpacing: 2,
        textShadow: SHADOW_TEXT,
      }}>
        +{show.bonus.toLocaleString()}
      </div>
    </div>
  );
}

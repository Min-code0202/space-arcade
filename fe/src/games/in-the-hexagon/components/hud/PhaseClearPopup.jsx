import { useState, useEffect, useRef } from 'react';
import {
  FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT, SHADOW_OUTLINE,
  PHASE_LABEL, phaseKey, pixelBorder, cx, cy, fsize,
} from './tokens.js';

// ── D1: 페이즈 클린 클리어 보너스 팝업 ─────────────
// phaseClearEvent.tick 이 새로 증가할 때마다 1.8s 노출
export function PhaseClearPopup({ phaseClearEvent }) {
  const [show, setShow] = useState(null);
  const timerRef    = useRef(null);
  const prevTickRef = useRef(0);

  useEffect(() => {
    if (!phaseClearEvent) return;
    if (phaseClearEvent.tick === prevTickRef.current) return;
    prevTickRef.current = phaseClearEvent.tick;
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
      gap: cy(6),
      animation: 'milestonePop 1.8s ease-out forwards',
      zIndex: 27, pointerEvents: 'none',
    }}>
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(11),
        letterSpacing: 6, color: '#8ab0c8',
        textShadow: SHADOW_TEXT,
      }}>
        ✦ 페이즈 퍼펙트 ✦
      </div>
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(26),
        fontWeight: 900, letterSpacing: 3, color,
        background: 'rgba(5,8,14,0.92)',
        padding: `${cy(8)} ${cx(24)}`,
        textShadow: SHADOW_OUTLINE,
        minWidth: cx(260), textAlign: 'center',
        whiteSpace: 'nowrap',
        ...pixelBorder(color, 2),
      }}>
        {PHASE_LABEL[show.phase] ?? show.phase} 퍼펙트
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

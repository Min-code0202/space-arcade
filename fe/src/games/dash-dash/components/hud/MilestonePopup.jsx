import { useState, useEffect, useRef } from 'react';
import {
  FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT, SHADOW_OUTLINE,
  pixelBorder, fsize,
} from './tokens.js';

// 콤보 마일스톤 팝업 (×10 / ×25 / ×50) — super-hexa 와 동일 패턴
export function MilestonePopup({ milestoneEvent }) {
  const [show, setShow]   = useState(null);
  const timerRef          = useRef(null);
  const prevTickRef       = useRef(0);

  useEffect(() => {
    if (!milestoneEvent) return;
    if (milestoneEvent.tick === prevTickRef.current) return;
    prevTickRef.current = milestoneEvent.tick;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShow(milestoneEvent);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setShow(null), 1500);
  }, [milestoneEvent]);

  if (!show) return null;

  return (
    <div key={show.tick} style={{
      position: 'absolute', top: '58%', left: '50%',
      transform: 'translate(-50%, -50%)',
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      gap: 6,
      animation: 'milestonePop 1.5s ease-out forwards',
      zIndex: 25, pointerEvents: 'none',
    }}>
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(28),
        fontWeight: 900, letterSpacing: 4,
        color: '#ffe080',
        background: 'rgba(10,6,2,0.92)',
        padding: '8px 22px',
        textShadow: SHADOW_OUTLINE,
        minWidth: 240, textAlign: 'center',
        whiteSpace: 'nowrap',
        ...pixelBorder('#ffe080', 2),
      }}>
        {show.label}
      </div>
      <div style={{
        fontFamily: FONT_NUMERIC, fontSize: fsize(14),
        color: '#ffc040', letterSpacing: 2,
        textShadow: SHADOW_TEXT,
      }}>
        +{show.bonus.toLocaleString()}
      </div>
    </div>
  );
}

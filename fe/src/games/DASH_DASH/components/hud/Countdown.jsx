import {
  FONT_DISPLAY, SHADOW_OUTLINE,
  phaseKey, pixelBorder, fsize,
} from './tokens.js';
import { Tutorial } from './Tutorial.jsx';

// 카운트다운 숫자 + 핵심 조작 가이드 (Tutorial은 로딩 중에도 노출됨)
export function Countdown({ countdown, phase }) {
  if (!countdown?.active) return null;
  const color   = phaseKey(phase);
  const isGo    = countdown.label === 'GO';
  const goColor = '#ffe080';

  return (
    <>
      <div style={{
        position: 'absolute', inset: 0,
        background: 'rgba(8,4,2,0.65)',
        zIndex: 22,
        pointerEvents: 'none',
      }} />

      <div key={countdown.label} style={{
        position: 'absolute', top: '18%', left: '50%',
        transform: 'translate(-50%, -50%)',
        fontFamily: FONT_DISPLAY,
        fontSize: fsize(isGo ? 96 : 128),
        fontWeight: 900,
        letterSpacing: isGo ? 12 : 0,
        color: isGo ? goColor : color,
        background: 'rgba(10,6,2,0.62)',
        padding: '8px 36px',
        animation: 'countdownPulse 1s ease-out forwards',
        textShadow: SHADOW_OUTLINE,
        zIndex: 30,
        ...pixelBorder(isGo ? goColor : color, 3),
      }}>
        {countdown.label}
      </div>

      <div style={{
        position: 'absolute', top: '54%', left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 25,
      }}>
        <Tutorial />
      </div>
    </>
  );
}

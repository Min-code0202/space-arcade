import {
  FONT_DISPLAY, SHADOW_OUTLINE,
  phaseKey, pixelBorder, fsize,
} from './tokens.js';

// 카운트다운 숫자만 — 가이드/튜토리얼은 GameCanvas 로딩 단계의 <Tutorial />에서만 노출.
// (이전엔 카운트다운에서도 Tutorial을 한 번 더 렌더해 정보가 두 번 떴음 → QA 피드백으로 제거.)
export function Countdown({ countdown, phase }) {
  if (!countdown?.active) return null;
  const color   = phaseKey(phase);
  const isGo    = countdown.label === '시작';   // HEXA/PLAGUE와 동일
  const goColor = '#ffe080';

  return (
    <>
      <div style={{
        position: 'absolute', inset: 0,
        background: 'rgba(8,4,2,0.55)',
        zIndex: 22,
        pointerEvents: 'none',
      }} />

      <div key={countdown.label} style={{
        position: 'absolute', top: '50%', left: '50%',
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
    </>
  );
}

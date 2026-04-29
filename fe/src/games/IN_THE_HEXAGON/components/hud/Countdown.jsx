import {
  FONT_DISPLAY, SHADOW_OUTLINE,
  phaseKey, pixelBorder, fsize,
} from './tokens.js';

// 카운트다운 숫자만 — 가이드/튜토리얼은 GameCanvas 로딩 단계의 <Tutorial />에서만 노출.
// (이전엔 여기서도 동일 가이드 패널을 보여줘 정보가 두 번 떴음 → QA 피드백으로 제거.)
export function Countdown({ countdown, phase }) {
  if (!countdown?.active) return null;
  const color   = phaseKey(phase);
  const isGo    = countdown.label === '시작';
  const goColor = '#ffe080';

  return (
    <>
      <div style={{
        position: 'absolute', inset: 0,
        background: 'rgba(2,4,8,0.55)',
        zIndex: 22,
        pointerEvents: 'none',
        animation: 'hudFadeIn 0.25s linear forwards',
      }} />

      <div key={countdown.label} style={{
        position: 'absolute', top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)',
        fontFamily: FONT_DISPLAY,
        fontSize: fsize(isGo ? 100 : 140),
        fontWeight: 900,
        letterSpacing: isGo ? 4 : 0,
        color: isGo ? goColor : color,
        background: 'rgba(5,8,14,0.62)',
        padding: '10px 40px',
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


import {
  FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT, SHADOW_OUTLINE,
  pixelBorder, fsize,
} from './tokens.js';

// VictoryBanner — _finish 직후 ~1.0s 전환 배너
// geometry 는 cleared (골인 도달) vs timeout (60s 만료) 구분이 진짜 있음
// 결과창 전 "무엇이 일어났는지" 명확히 전달
export function VictoryBanner({ victoryActive, victoryReason }) {
  if (!victoryActive) return null;
  const cleared = victoryReason === 'cleared';
  const label   = cleared ? '완주!' : '시간 초과';
  const color   = cleared ? '#ffe080' : '#ff6040';
  const subtitle = cleared ? '✦ GOAL 도달 ✦' : '✦ 셋 종료 ✦';

  return (
    <div style={{
      position: 'absolute', inset: 0,
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      gap: 12,
      zIndex: 55,
      pointerEvents: 'none',
      animation: 'hudFadeIn 0.25s linear forwards',
    }}>
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(13),
        letterSpacing: 6, color,
        textShadow: SHADOW_TEXT, whiteSpace: 'nowrap',
      }}>
        {subtitle}
      </div>
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(56),
        fontWeight: 900, letterSpacing: 6,
        color,
        background: 'rgba(10,6,2,0.94)',
        padding: '12px 40px',
        textShadow: SHADOW_OUTLINE,
        whiteSpace: 'nowrap',
        animation: 'victoryScale 1.0s ease-out forwards',
        ...pixelBorder(color, 3),
      }}>
        {label}
      </div>
      <div style={{
        fontFamily: FONT_NUMERIC, fontSize: fsize(12),
        color: '#a89070', letterSpacing: 2,
        textShadow: SHADOW_TEXT, whiteSpace: 'nowrap',
      }}>
        점수 집계 중…
      </div>
    </div>
  );
}

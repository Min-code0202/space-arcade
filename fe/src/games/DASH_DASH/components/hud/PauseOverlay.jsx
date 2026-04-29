import {
  FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT, SHADOW_OUTLINE, fsize,
} from './tokens.js';

// 일시정지 전체화면 오버레이 — Esc 키로 토글
export function PauseOverlay({ paused }) {
  if (!paused) return null;

  return (
    <div style={{
      position: 'absolute', inset: 0,
      background: 'rgba(6,4,2,0.74)',
      backdropFilter: 'blur(3px)',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      gap: 14,
      zIndex: 50,
      animation: 'hudFadeIn 0.18s linear forwards',
    }}>
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(54),
        fontWeight: 900, letterSpacing: 4,
        color: '#ffe080',
        textShadow: SHADOW_OUTLINE,
      }}>
        일시정지
      </div>
      <div style={{
        fontFamily: FONT_NUMERIC, fontSize: fsize(12),
        color: '#a89070', letterSpacing: 1,
        textShadow: SHADOW_TEXT,
      }}>
        Esc 키로 이어하기
      </div>
    </div>
  );
}

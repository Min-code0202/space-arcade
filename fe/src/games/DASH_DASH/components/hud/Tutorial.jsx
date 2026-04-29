import { FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT, pixelBorder, fsize } from './tokens.js';

/**
 * 게임 조작 가이드 — 에셋 로딩 단계에서만 노출.
 * 핵심 한 줄 + 키 안내 1~2개. 장애물 종류 등 부가설명은 제거 (인게임에서 자연스럽게 학습).
 */
export function Tutorial() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', gap: 18,
      background: 'rgba(10,6,2,0.94)',
      padding: '28px 36px',
      minWidth: 420, maxWidth: 560,
      ...pixelBorder('#8a6a28', 2),
    }}>
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(22),
        letterSpacing: 4, color: '#ffe080',
        textShadow: SHADOW_TEXT, textAlign: 'center',
      }}>
        60초 안에 GOAL까지!
      </div>

      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14,
        fontFamily: FONT_DISPLAY, fontSize: fsize(20),
        color: '#fff0c8', textShadow: SHADOW_TEXT,
      }}>
        <Key>Space</Key>
        <span style={{ color: '#a89070', fontSize: fsize(14) }}>또는</span>
        <Key>↑</Key>
        <span style={{ marginLeft: 6 }}>점프</span>
      </div>

      <div style={{
        textAlign: 'center', fontFamily: FONT_NUMERIC, fontSize: fsize(14),
        color: '#c0a890', letterSpacing: 1, textShadow: SHADOW_TEXT,
      }}>
        장애물 피하고 코인 모으기
      </div>
    </div>
  );
}

function Key({ children }) {
  return (
    <span style={{
      display: 'inline-block',
      minWidth: 32, padding: '6px 14px',
      background: 'rgba(40,26,10,0.92)',
      color: '#ffe8b0',
      fontFamily: FONT_NUMERIC, fontSize: fsize(16),
      fontWeight: 700, letterSpacing: 1,
      textAlign: 'center', textShadow: SHADOW_TEXT,
      whiteSpace: 'nowrap',
      ...pixelBorder('#c8a060', 2),
    }}>
      {children}
    </span>
  );
}

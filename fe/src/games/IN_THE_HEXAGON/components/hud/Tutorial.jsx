import { FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT, pixelBorder, fsize } from './tokens.js';

/**
 * HEX 조작 가이드 — 에셋 로딩 단계에서만 노출.
 * 핵심 한 줄 + 좌/우 키 안내. Phase/장애물/대시 디테일은 제거 (자연스럽게 학습).
 */
export function Tutorial() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', gap: 18,
      background: 'rgba(5,8,14,0.94)',
      padding: '28px 36px',
      minWidth: 420, maxWidth: 560,
      ...pixelBorder('#486078', 2),
    }}>
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(22),
        letterSpacing: 4, color: '#ffe080',
        textShadow: SHADOW_TEXT, textAlign: 'center',
      }}>
        벽의 빈 틈으로 통과!
      </div>

      <div style={{
        display: 'flex', flexDirection: 'column', gap: 12,
        fontFamily: FONT_DISPLAY, fontSize: fsize(18),
        color: '#e8f0f8', textShadow: SHADOW_TEXT,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <Key>←</Key>
          <Key>→</Key>
          <span style={{ marginLeft: 4 }}>커서 회전</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <Key>Space</Key>
          <span style={{ marginLeft: 4 }}>가까운 틈으로 순간이동</span>
        </div>
      </div>

      <div style={{
        textAlign: 'center', fontFamily: FONT_NUMERIC, fontSize: fsize(14),
        color: '#8aa8c0', letterSpacing: 1, textShadow: SHADOW_TEXT,
      }}>
        60초 동안 살아남기
      </div>
    </div>
  );
}

function Key({ children }) {
  return (
    <span style={{
      display: 'inline-block',
      minWidth: 32, padding: '6px 14px',
      background: 'rgba(30,48,64,0.92)',
      color: '#e8f0f8',
      fontFamily: FONT_NUMERIC, fontSize: fsize(16),
      fontWeight: 700, letterSpacing: 1,
      textAlign: 'center', textShadow: SHADOW_TEXT,
      whiteSpace: 'nowrap',
      ...pixelBorder('#8ab0c8', 2),
    }}>
      {children}
    </span>
  );
}

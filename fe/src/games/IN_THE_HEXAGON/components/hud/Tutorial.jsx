import { FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT, pixelBorder, fsize } from './tokens.js';
import { HexTutorialDemo } from './TutorialDemo.jsx';

/**
 * HEX 조작 가이드 — 에셋 로딩 단계에서만 노출.
 * 텍스트 키 안내 대신 SVG 미니 데모로 회전+gap 통과를 직관적으로 보여줌.
 */
export function Tutorial() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16,
      background: 'rgba(5,8,14,0.94)',
      padding: '24px 28px',
      ...pixelBorder('#486078', 2),
    }}>
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(22),
        letterSpacing: 4, color: '#ffe080',
        textShadow: SHADOW_TEXT, textAlign: 'center',
      }}>
        벽의 빈 틈으로 통과!
      </div>

      <HexTutorialDemo />

      <div style={{
        textAlign: 'center', fontFamily: FONT_NUMERIC, fontSize: fsize(13),
        color: '#8aa8c0', letterSpacing: 1, textShadow: SHADOW_TEXT,
        lineHeight: 1.5,
      }}>
        <b style={{ color: '#ffe080' }}>← →</b> 커서 회전 ·{' '}
        <b style={{ color: '#ffe080' }}>Space</b> 가까운 틈으로 순간이동
      </div>
    </div>
  );
}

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
        textAlign: 'center', fontFamily: FONT_NUMERIC, fontSize: fsize(14),
        color: '#cad8e8', letterSpacing: 1, textShadow: SHADOW_TEXT,
        lineHeight: 1.7,
      }}>
        <div>
          <b style={{ color: '#ffe080' }}>← →</b> 커서 회전
        </div>
        <div>
          <b style={{ color: '#ff80d0' }}>Shift</b> 회전 가속
          <span style={{ opacity: 0.6 }}> (방향키와 함께 — 1.55× 빠르게)</span>
        </div>
        <div>
          <b style={{ color: '#80d0ff' }}>Space</b> 대시
          <span style={{ opacity: 0.6 }}> (가장 가까운 틈으로 순간이동, 2.8초 쿨다운)</span>
        </div>
      </div>
    </div>
  );
}

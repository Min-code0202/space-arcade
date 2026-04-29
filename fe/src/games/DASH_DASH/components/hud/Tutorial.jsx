import { FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT, pixelBorder, fsize } from './tokens.js';
import { DashTutorialDemo } from './TutorialDemo.jsx';

/**
 * 게임 조작 가이드 — 에셋 로딩 단계에서만 노출.
 * 텍스트 키 안내 대신 실제 스프라이트 미니 데모로 시나리오를 보여줘 즉각 이해 유도.
 */
export function Tutorial() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16,
      background: 'rgba(10,6,2,0.94)',
      padding: '24px 28px',
      ...pixelBorder('#8a6a28', 2),
    }}>
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(22),
        letterSpacing: 4, color: '#ffe080',
        textShadow: SHADOW_TEXT, textAlign: 'center',
      }}>
        60초 안에 GOAL까지!
      </div>

      <DashTutorialDemo />

      <div style={{
        textAlign: 'center', fontFamily: FONT_NUMERIC, fontSize: fsize(13),
        color: '#c0a890', letterSpacing: 1, textShadow: SHADOW_TEXT,
        lineHeight: 1.5,
      }}>
        장애물 다가오면 <b style={{ color: '#ffe080' }}>Space / ↑</b>로 점프 — 코인 줍기
      </div>
    </div>
  );
}

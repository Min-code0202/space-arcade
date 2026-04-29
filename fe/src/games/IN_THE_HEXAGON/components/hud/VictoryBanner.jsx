import {
  FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT, SHADOW_OUTLINE,
  pixelBorder, fsize,
} from './tokens.js';

// ── VictoryBanner — _finish 와 ResultOverlay 사이 1.0s 전환 배너 ────
// 이 게임은 스코어 어택 미니게임 → "생존" / "클리어" 가 아니라 "셋 종료"
// 60초 플레이가 끝났음을 명확히 알리고 결과창 준비 시간을 제공
export function VictoryBanner({ victoryActive }) {
  if (!victoryActive) return null;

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
        letterSpacing: 6, color: '#ffe080',
        textShadow: SHADOW_TEXT, whiteSpace: 'nowrap',
      }}>
        ✦ 셋 종료 ✦
      </div>
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(56),
        fontWeight: 900, letterSpacing: 6,
        color: '#ffe080',
        background: 'rgba(5,8,14,0.92)',
        padding: '12px 36px',
        textShadow: SHADOW_OUTLINE,
        whiteSpace: 'nowrap',
        animation: 'victoryScale 1.0s ease-out forwards',
        ...pixelBorder('#ffe080', 3),
      }}>
        점수 집계 중
      </div>
    </div>
  );
}

import {
  FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT, SHADOW_OUTLINE,
  pixelBorder, fsize,
} from './tokens.js';

// ── FinaleBanner — 마지막 2.5초 상단 slim 배너 ──────
// 피드백: 중앙 큰 배너는 게임 시야 가림. 상단 한 줄로 변경.
//         silence 제거로 벽이 끝까지 나오므로 이 배너는 "분위기 강조" 역할만.
export function FinaleBanner({ finaleActive }) {
  if (!finaleActive) return null;

  return (
    <div style={{
      position: 'absolute', top: 70, left: '50%',
      transform: 'translateX(-50%)',
      display: 'flex', alignItems: 'center', gap: 12,
      background: 'rgba(5,8,14,0.88)',
      padding: '6px 18px',
      zIndex: 22,
      pointerEvents: 'none',
      animation: 'hudFadeIn 0.25s linear forwards',
      ...pixelBorder('#ffe080', 2),
    }}>
      <span style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(10),
        letterSpacing: 4, color: '#ffe080',
        textShadow: SHADOW_TEXT, whiteSpace: 'nowrap',
      }}>
        ✦ 피날레
      </span>
      <span style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(16),
        fontWeight: 900, letterSpacing: 2, color: '#ffe080',
        textShadow: SHADOW_OUTLINE, whiteSpace: 'nowrap',
      }}>
        마지막 구간
      </span>
      <span style={{
        fontFamily: FONT_NUMERIC, fontSize: fsize(11),
        color: '#8ab0c8', letterSpacing: 0.5,
        textShadow: SHADOW_TEXT, whiteSpace: 'nowrap',
      }}>
        점수 올릴 마지막 기회
      </span>
    </div>
  );
}

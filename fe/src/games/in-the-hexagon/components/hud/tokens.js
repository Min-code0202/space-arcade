// ── HUD 디자인 토큰 + 좌표 헬퍼 ──────────────────
import { PHASE as P } from '../../game/constants.js';

export const PHASE_LABEL = {
  JAZZ:      '재즈 바',
  CLASSICAL: '클래식 홀',
  HIPHOP:    '블록 파티',
  ROCK:      '록 아레나',
  EDM:       'EDM 드롭',
};

export const PHASE_HINT = {
  JAZZ:      '← / → — 스윙 타고 흘려보내기',
  CLASSICAL: '← / → — 정박으로 자리 잡기',
  HIPHOP:    '← / → — 엇박 바운스',
  ROCK:      '← / → — 드럼 리듬에 몸 맡기기',
  EDM:       '← / → — 드롭을 뚫고 나가기',
};

export const FONT_DISPLAY   = "'Cinzel', 'Malgun Gothic', '맑은 고딕', sans-serif";
export const FONT_NUMERIC   = "'DotGothic16', 'Malgun Gothic', '맑은 고딕', monospace";
export const SHADOW_TEXT    = '1px 1px 0 rgba(0,0,0,0.9), 2px 2px 0 rgba(0,0,0,0.55)';
export const SHADOW_OUTLINE = '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 2px 2px 2px rgba(0,0,0,0.6)';
export const PANEL_BG       = 'rgba(5,8,14,0.78)';

// 캔버스 좌표 → % (960×540 기준)
export const cx = (px) => `${(px / 960 * 100).toFixed(3)}%`;
export const cy = (px) => `${(px / 540 * 100).toFixed(3)}%`;

// fsize — 작은 화면에서도 가독성 확보
//   min floor: 10px 이상 보장 (이전 0.55× = 5.5px 로 가독성 붕괴했음)
//   이상적 크기: cqh 비례 (960×540 기준)
//   max: 1.6× (너무 커지는 것 방지)
export const fsize = (px) => {
  const minPx = Math.max(10, Math.round(px * 0.72));
  const ideal = (px / 540 * 100).toFixed(2);
  const maxPx = Math.round(px * 1.6);
  return `clamp(${minPx}px, ${ideal}cqh, ${maxPx}px)`;
};

// padding 헬퍼 — cx/cy 비례 + 최소 px floor
export const cpadV = (px) => `clamp(${Math.max(4, Math.round(px * 0.7))}px, ${cy(px)}, ${Math.round(px * 1.6)}px)`;
export const cpadH = (px) => `clamp(${Math.max(6, Math.round(px * 0.7))}px, ${cx(px)}, ${Math.round(px * 1.6)}px)`;

// 픽셀 보더 — boxShadow 4방향 오프셋
export const pixelBorder = (color, size = 2) => ({
  boxShadow: [
    `-${size}px 0 0 0 ${color}`,
    `${size}px 0 0 0 ${color}`,
    `0 -${size}px 0 0 ${color}`,
    `0 ${size}px 0 0 ${color}`,
  ].join(', '),
});

export const phaseKey = (name) => (P[name] ?? P.JAZZ).key;

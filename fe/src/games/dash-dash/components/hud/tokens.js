// ── HUD 디자인 토큰 + 좌표/폰트 헬퍼 ──────────────
import { PHASE as P } from '../../game/constants.js';

export const PHASE_LABEL = {
  NORMAL:  'Arcane',
  FLIGHT:  'Astral',
  FLIP:    'Reversal',
  EXTREME: 'Inferno',
};

export const FONT_DISPLAY   = "'Cinzel', 'Malgun Gothic', '맑은 고딕', sans-serif";
export const FONT_NUMERIC   = "'DotGothic16', 'Malgun Gothic', '맑은 고딕', monospace";
export const SHADOW_TEXT    = '1px 1px 0 rgba(0,0,0,0.9), 2px 2px 0 rgba(0,0,0,0.55)';
export const SHADOW_OUTLINE = '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 2px 2px 2px rgba(0,0,0,0.6)';
export const PANEL_BG       = 'rgba(10,6,2,0.78)';

export const cx = (px) => `${(px / 960 * 100).toFixed(3)}%`;
export const cy = (px) => `${(px / 540 * 100).toFixed(3)}%`;

// fsize — 작은 화면에서도 가독성 확보 (floor 10px)
export const fsize = (px) => {
  const minPx = Math.max(10, Math.round(px * 0.72));
  const ideal = (px / 540 * 100).toFixed(2);
  const maxPx = Math.round(px * 1.6);
  return `clamp(${minPx}px, ${ideal}cqh, ${maxPx}px)`;
};

export const cpadV = (px) => `clamp(${Math.max(4, Math.round(px * 0.7))}px, ${cy(px)}, ${Math.round(px * 1.6)}px)`;
export const cpadH = (px) => `clamp(${Math.max(6, Math.round(px * 0.7))}px, ${cx(px)}, ${Math.round(px * 1.6)}px)`;

export const pixelBorder = (color, size = 2) => ({
  boxShadow: [
    `-${size}px 0 0 0 ${color}`,
    `${size}px 0 0 0 ${color}`,
    `0 -${size}px 0 0 ${color}`,
    `0 ${size}px 0 0 ${color}`,
  ].join(', '),
});

export const phaseKey = (name) => (P[name] ?? P.NORMAL).key;

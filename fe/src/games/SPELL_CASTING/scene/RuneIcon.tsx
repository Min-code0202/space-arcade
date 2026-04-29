import type { ReactElement } from 'react';
import { ASSETS } from '../assetRegistry';
import type { RuneKey } from '../core/types';

interface RuneIconProps {
  rune: RuneKey;
  size: number;
  /** 외곽선/필 색상. SVG fallback에서만 사용. */
  color?: string;
  /** true면 무조건 SVG fallback 사용 (디버깅/시각 비교용). */
  forceSvg?: boolean;
}

/**
 * 4원소 룬 아이콘.
 *
 * D = 불 / F = 물 / J = 바람 / K = 땅
 *
 * 기본은 다운받은 PNG 아이콘 (Elemental Skills *_book.png) 사용.
 * 이미지 로드 실패 시 SVG fallback으로 자동 전환.
 */
export function RuneIcon({ rune, size, color, forceSvg = false }: RuneIconProps): ReactElement {
  if (!forceSvg) {
    return (
      <img
        src={ASSETS.rune[rune]}
        alt={rune}
        width={size}
        height={size}
        style={{ imageRendering: 'pixelated', objectFit: 'contain' }}
      />
    );
  }
  return <RuneSvgFallback rune={rune} size={size} color={color} />;
}

/** 에셋 없을 때나 디버깅용 SVG. import.meta.env.DEV 등으로 토글 가능. */
function RuneSvgFallback({ rune, size, color }: RuneIconProps): ReactElement {
  const fill = color ?? RUNE_FILL[rune];
  const stroke = RUNE_STROKE[rune];
  switch (rune) {
    case 'D':
      // 불꽃
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M 16 4 C 22 12 26 16 22 22 C 22 26 19 28 16 28 C 13 28 10 26 10 22 C 8 18 12 14 14 16 C 13 12 14 8 16 4 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'F':
      // 물방울
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M 16 4 C 22 12 26 18 26 22 C 26 26 22 28 16 28 C 10 28 6 26 6 22 C 6 18 10 12 16 4 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <ellipse cx="13" cy="20" rx="2" ry="3" fill="rgba(255,255,255,0.55)" />
        </svg>
      );
    case 'J':
      // 바람 (회오리 호)
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M 6 12 C 14 8 22 8 26 14"
            fill="none"
            stroke={fill}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M 6 18 C 16 14 22 14 26 20"
            fill="none"
            stroke={fill}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M 10 24 C 16 22 22 22 24 26"
            fill="none"
            stroke={fill}
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'K':
      // 땅 (산)
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M 4 26 L 12 12 L 18 20 L 22 14 L 28 26 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M 10 14 L 12 12 L 14 14 Z" fill="rgba(255,255,255,0.4)" />
        </svg>
      );
  }
}

const RUNE_FILL: Record<RuneKey, string> = {
  D: '#ff7a4a',
  F: '#4aaaff',
  J: '#7adf8a',
  K: '#d4a44a',
};
const RUNE_STROKE: Record<RuneKey, string> = {
  D: '#a32a0a',
  F: '#1a4a8a',
  J: '#2a7a3a',
  K: '#7a5a2a',
};

export const RUNE_COLOR: Record<RuneKey, string> = RUNE_FILL;

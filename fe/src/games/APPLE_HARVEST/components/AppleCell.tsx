import { motion } from 'framer-motion'
import type { Apple } from '../game/grid'

interface AppleCellProps {
  apple: Apple
  highlighted: boolean   // 현재 드래그 영역 안인지
  cellSize: number       // 픽셀 크기 (cqw 환산)
}

/**
 * 단일 사과 셀 — 빨간 원 + 숫자 + 작은 잎.
 * removed 시 framer-motion exit 애니메이션 (scale + fade).
 */
export function AppleCell({ apple, highlighted, cellSize }: AppleCellProps) {
  if (apple.removed) return null

  const r = cellSize * 0.42

  return (
    <motion.div
      initial={{ scale: 0.7, opacity: 0 }}
      animate={{
        scale: highlighted ? 1.08 : 1,
        opacity: 1,
      }}
      exit={{ scale: 0.3, opacity: 0, rotate: 30 }}
      transition={{ type: 'spring', damping: 18, stiffness: 280 }}
      style={{
        position: 'absolute',
        left: apple.col * cellSize,
        top: apple.row * cellSize,
        width: cellSize,
        height: cellSize,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',         // grid 단에서 마우스 처리
      }}
    >
      <svg width={r * 2} height={r * 2} viewBox="-50 -50 100 100">
        {/* 잎 */}
        <path
          d="M-2 -42 Q-12 -50 -18 -42 Q-12 -36 -2 -38 Z"
          fill="#4caf50"
          stroke="#2e7d32"
          strokeWidth="2"
          opacity={highlighted ? 1 : 0.85}
        />
        {/* 사과 본체 — 빨강에서 약간 그라데이션 */}
        <defs>
          <radialGradient id={`apple-grad-${apple.col}-${apple.row}`} cx="-0.2" cy="-0.3" r="1">
            <stop offset="0%"  stopColor="#ff6b6b" />
            <stop offset="60%" stopColor="#e63946" />
            <stop offset="100%" stopColor="#a71d2a" />
          </radialGradient>
        </defs>
        <circle
          cx="0" cy="2"
          r="40"
          fill={`url(#apple-grad-${apple.col}-${apple.row})`}
          stroke={highlighted ? '#fff' : '#7a1623'}
          strokeWidth={highlighted ? 4 : 2.5}
        />
        {/* 광택 */}
        <ellipse cx="-14" cy="-12" rx="10" ry="6"
                 fill="#ffd5d5" opacity="0.55" />
        {/* 숫자 */}
        <text
          x="0" y="14"
          fill="#fff"
          fontSize="42"
          fontWeight="900"
          textAnchor="middle"
          fontFamily="system-ui, -apple-system, sans-serif"
          style={{ filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.4))' }}
        >
          {apple.value}
        </text>
      </svg>
    </motion.div>
  )
}

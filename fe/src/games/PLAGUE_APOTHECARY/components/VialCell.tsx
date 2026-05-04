import { motion } from 'framer-motion'
import type { Vial } from '../game/grid'

interface VialCellProps {
  vial: Vial
  highlighted: boolean
  cellSize: number
}

/**
 * 단일 약병 셀.
 * - 인라인 SVG로 그린 약병 — 라벨 영역에 dram 숫자.
 * - 자산 의존성 없음 → 작은 사이즈에서도 또렷, 모든 약병 동일 룩 (사과게임처럼).
 * - removed 시 위로 튀어올랐다 떨어지는 exit 애니메이션.
 */
export function VialCell({ vial, highlighted, cellSize }: VialCellProps) {
  if (vial.removed) return null

  const fallDir = ((vial.col + vial.row) % 2 === 0 ? 1 : -1) * (15 + (vial.col % 7) * 3)
  const fallDistance = cellSize * 12

  return (
    <motion.div
      initial={{ scale: 0.7, opacity: 0, y: -cellSize * 0.5 }}
      animate={{
        scale: highlighted ? 1.12 : 1,
        opacity: 1,
        y: 0,
      }}
      exit={{
        y: [0, -cellSize * 0.6, fallDistance],
        x: [0, 0, fallDir],
        rotate: [0, -10, fallDir * 35],
        scale: [highlighted ? 1.12 : 1, 1.18, 0.6],
        opacity: [1, 1, 0],
      }}
      transition={{
        type: 'spring', damping: 18, stiffness: 280,
        y:       { duration: 0.7, times: [0, 0.18, 1], ease: ['easeOut', 'easeIn'] },
        x:       { duration: 0.7, times: [0, 0.18, 1] },
        rotate:  { duration: 0.7, times: [0, 0.18, 1] },
        scale:   { duration: 0.7, times: [0, 0.18, 1] },
        opacity: { duration: 0.7, times: [0, 0.18, 1] },
      }}
      style={{
        position: 'absolute',
        left: vial.col * cellSize,
        top: vial.row * cellSize,
        width: cellSize,
        height: cellSize,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: 1,
      }}
    >
      <svg
        viewBox="0 0 100 100"
        width={cellSize * 0.9}
        height={cellSize * 0.95}
        style={{
          filter: highlighted
            ? 'drop-shadow(0 0 6px rgba(255,224,128,0.85)) drop-shadow(0 0 12px rgba(212,160,106,0.6))'
            : 'drop-shadow(0 2px 3px rgba(0,0,0,0.85))',
          transition: 'filter 120ms ease-out',
        }}
      >
        {/* cork (코르크 마개) */}
        <rect x="38" y="10" width="24" height="12" rx="2"
          fill="#7a4a22" stroke="#3a1f0c" strokeWidth="1.2" />
        {/* 봉랍 (sealing wax) */}
        <ellipse cx="50" cy="22" rx="14" ry="3.5" fill="#8a1818" />
        <path d="M 38 22 Q 42 28 50 25 Q 58 28 62 22 Z" fill="#7a1414" />

        {/* 약병 본체 (유리병) — 어두운 윤곽 + 밝은 액체 */}
        <path
          d="M 42 24 L 42 32 Q 30 38 30 50 L 30 80 Q 30 92 42 92 L 58 92 Q 70 92 70 80 L 70 50 Q 70 38 58 32 L 58 24 Z"
          fill="rgba(220,200,170,0.92)"
          stroke="#3a1f0c"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* 유리 하이라이트 */}
        <path
          d="M 36 50 Q 34 70 38 86"
          stroke="rgba(255,255,255,0.4)"
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
        />

        {/* 라벨 — 숫자 배경 */}
        <rect x="34" y="58" width="32" height="22" rx="2"
          fill="#f5e0b8" stroke="#5a3a1a" strokeWidth="1" />

        {/* dram 숫자 */}
        <text
          x="50" y="76"
          fill="#3a1808"
          fontSize="20"
          fontWeight="900"
          textAnchor="middle"
          fontFamily="'Cinzel', 'Trajan Pro', Georgia, serif"
          style={{ filter: 'drop-shadow(0 1px 0 rgba(255,224,180,0.7))' }}
        >
          {vial.value}
        </text>
      </svg>
    </motion.div>
  )
}

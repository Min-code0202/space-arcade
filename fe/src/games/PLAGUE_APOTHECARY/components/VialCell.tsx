import { motion } from 'framer-motion'
import type { Vial } from '../game/grid'
import { PLAGUE_APOTHECARY_ASSETS } from '../assets'

interface VialCellProps {
  vial: Vial
  highlighted: boolean
  cellSize: number
}

/**
 * 단일 약병 셀 — CDN 손그림 자산 (라벨에 숫자 박혀있음).
 * removed 시 위로 튀어올랐다 떨어지는 exit 애니메이션.
 */
export function VialCell({ vial, highlighted, cellSize }: VialCellProps) {
  if (vial.removed) return null

  const fallDir = ((vial.col + vial.row) % 2 === 0 ? 1 : -1) * (15 + (vial.col % 7) * 3)
  const fallDistance = cellSize * 12
  const src = PLAGUE_APOTHECARY_ASSETS.vials[vial.value] ?? PLAGUE_APOTHECARY_ASSETS.vials[1]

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
      <img
        src={src}
        alt=""
        draggable={false}
        style={{
          width: cellSize * 0.92,
          height: cellSize * 0.92,
          objectFit: 'contain',
          userSelect: 'none',
          filter: highlighted
            ? 'drop-shadow(0 0 8px rgba(255,224,128,0.85)) drop-shadow(0 0 14px rgba(212,160,106,0.6))'
            : 'drop-shadow(0 2px 4px rgba(0,0,0,0.7))',
          transition: 'filter 120ms ease-out',
        }}
      />
    </motion.div>
  )
}

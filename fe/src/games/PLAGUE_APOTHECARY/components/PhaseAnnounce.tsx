import { motion, AnimatePresence } from 'framer-motion'
import { COLOR, FONT_DISPLAY, FONT_NUMERIC } from '../tokens'

interface PhaseAnnounceProps {
  /** 현재 표시할 페이즈(1-based). null이면 미노출. */
  phase: number | null
  /** 새 TARGET dram 값. */
  target: number
}

/**
 * 페이즈 전환 순간 화면 중앙에 큰 알림.
 * App.tsx에서 currentPhase 변경 감지 → 1.5초 노출 후 자동 사라짐.
 * idle 시점(initial mount, 첫 페이즈 시작)에는 노출 안 함.
 */
export function PhaseAnnounce({ phase, target }: PhaseAnnounceProps) {
  return (
    <AnimatePresence>
      {phase !== null && (
        <motion.div
          key={`phase-${phase}`}
          initial={{ opacity: 0, scale: 1.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.35 } }}
          transition={{ type: 'spring', damping: 20, stiffness: 200 }}
          style={{
            position: 'absolute',
            top: '38%', left: '50%',
            transform: 'translate(-50%, -50%)',
            zIndex: 35,
            pointerEvents: 'none',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
            padding: '24px 48px',
            background: 'radial-gradient(ellipse at center, rgba(60,30,20,0.92), rgba(8,4,4,0.96) 75%)',
            border: `2px solid ${COLOR.amberHi}`,
            borderRadius: 12,
            boxShadow: '0 0 48px rgba(255,208,96,0.7), inset 0 0 24px rgba(212,160,106,0.18)',
          }}
        >
          <div style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 12, fontWeight: 700,
            letterSpacing: 6,
            color: 'rgba(212,160,106,0.85)',
          }}>
            ◆ PHASE {phase} ◆
          </div>
          <div style={{
            display: 'flex', alignItems: 'baseline', gap: 12,
          }}>
            <span style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 14, letterSpacing: 4, color: COLOR.amber,
            }}>
              TARGET
            </span>
            <span style={{
              fontFamily: FONT_NUMERIC,
              fontSize: 56, fontWeight: 700,
              color: COLOR.amberHi,
              lineHeight: 1,
              textShadow: '0 0 24px rgba(255,208,96,0.8), 0 4px 8px rgba(0,0,0,0.9)',
            }}>{target}</span>
            <span style={{
              fontFamily: FONT_DISPLAY,
              fontSize: 14, opacity: 0.7, color: COLOR.amber,
            }}>dram</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

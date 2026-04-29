// 슬롯 reveal → 게임 시작 사이의 "우주 차원이동" 전환 효과.
// 컨셉: 보라/시안 톤의 우주 웜홀로 빨려들어가는 느낌. 레인보우/conic 색조 제거.
// 모든 색은 GamePage의 보라 우주 배경(`#06030f → #1a0f33`)과 통일.
import { useEffect } from 'react'
import { motion } from 'framer-motion'

interface PortalTransitionProps {
  durationMs?: number          // 기본 3000ms — SlotReveal 종료 후 게임 mount까지 흡수
  onComplete?: () => void
}

export default function PortalTransition({
  durationMs = 3000,
  onComplete,
}: PortalTransitionProps) {
  useEffect(() => {
    if (!onComplete) return
    const t = setTimeout(onComplete, durationMs)
    return () => clearTimeout(t)
  }, [onComplete, durationMs])

  const sec = durationMs / 1000

  return (
    <div
      className="absolute inset-0 z-50 pointer-events-none overflow-hidden"
      style={{
        // 우주 배경 — 깊은 보라 vignette + 흐릿한 별 점들
        background: `
          radial-gradient(ellipse at center, rgba(40,20,80,0) 0%, rgba(10,5,25,0.6) 60%, rgba(2,1,8,0.95) 100%),
          radial-gradient(2px 2px at 20% 30%, rgba(255,255,255,0.6), transparent),
          radial-gradient(1px 1px at 70% 60%, rgba(200,180,255,0.5), transparent),
          radial-gradient(1.5px 1.5px at 40% 80%, rgba(180,160,240,0.4), transparent),
          radial-gradient(1px 1px at 85% 25%, rgba(220,200,255,0.5), transparent),
          radial-gradient(2px 2px at 15% 70%, rgba(160,140,220,0.4), transparent)
        `,
        perspective: '1200px',
      }}
    >
      {/* 1) 별들이 중심으로 빨려들어가는 효과 — radial blur + scale */}
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 1, 0.4] }}
        transition={{ duration: sec, ease: 'easeInOut', times: [0, 0.15, 0.8, 1] }}
        style={{
          background: `
            radial-gradient(circle at 50% 50%, transparent 0%, transparent 35%, rgba(80,40,160,0.15) 60%, rgba(40,20,100,0.6) 100%)
          `,
        }}
      />

      {/* 2) 외곽에서 중심으로 빨려들어가는 별 streak 라인 (radial repeating) */}
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0, scale: 0.4, rotate: 0 }}
        animate={{
          opacity: [0, 0.8, 0.95, 0.6, 0],
          scale:   [0.4, 1.3, 2.0, 3.0, 4.0],
          rotate:  [0, 80, 160, 240, 320],
        }}
        transition={{ duration: sec, ease: [0.3, 0.1, 0.7, 1], times: [0, 0.2, 0.45, 0.75, 1] }}
        style={{
          background: `
            repeating-conic-gradient(from 0deg at 50% 50%,
              transparent 0deg,
              transparent 8deg,
              rgba(140,100,220,0.35) 9deg,
              rgba(180,150,255,0.55) 10deg,
              transparent 11deg,
              transparent 18deg)
          `,
          maskImage:        'radial-gradient(circle at center, transparent 8%, black 30%, black 70%, transparent 92%)',
          WebkitMaskImage:  'radial-gradient(circle at center, transparent 8%, black 30%, black 70%, transparent 92%)',
          mixBlendMode: 'screen',
          filter: 'blur(0.5px)',
        }}
      />

      {/* 3) 웜홀 turbulence 링 — 이중 회전, 보라/시안 단색 */}
      <motion.div
        className="absolute left-1/2 top-1/2 rounded-full"
        style={{
          width: '80vmin', height: '80vmin',
          marginLeft: '-40vmin', marginTop: '-40vmin',
          background: `
            radial-gradient(circle at 50% 50%,
              transparent 30%,
              rgba(120,80,220,0.25) 45%,
              rgba(80,160,255,0.15) 65%,
              transparent 85%)
          `,
          filter: 'blur(20px)',
          mixBlendMode: 'screen',
        }}
        initial={{ opacity: 0, scale: 0.5, rotate: 0 }}
        animate={{
          opacity: [0, 0.7, 0.9, 0.5, 0],
          scale:   [0.5, 1, 1.4, 1.8, 2.4],
          rotate:  [0, 180, 360, 540, 720],
        }}
        transition={{ duration: sec, ease: [0.4, 0.05, 0.6, 1], times: [0, 0.25, 0.5, 0.75, 1] }}
      />

      {/* 4) 중심 코어 — 작고 밝은 백색 점이 천천히 커지며 화이트아웃 */}
      <motion.div
        className="absolute left-1/2 top-1/2 rounded-full"
        style={{
          width: '6vmin', height: '6vmin',
          marginLeft: '-3vmin', marginTop: '-3vmin',
          background: 'radial-gradient(circle, #ffffff 0%, #d8c8ff 30%, rgba(180,140,255,0.4) 70%, transparent 100%)',
          boxShadow: '0 0 60px 20px rgba(180,140,255,0.6), 0 0 140px 40px rgba(120,80,220,0.4)',
        }}
        initial={{ opacity: 0, scale: 0 }}
        animate={{
          opacity: [0, 0.5, 0.85, 1, 0.95, 0],
          scale:   [0, 0.8, 1.5, 3, 8, 20],
        }}
        transition={{ duration: sec, ease: [0.55, 0, 0.45, 1], times: [0, 0.2, 0.4, 0.65, 0.9, 1] }}
      />

      {/* 5) 마지막 화이트아웃 iris — 중심에서 바깥으로 확장 */}
      <motion.div
        className="absolute inset-0"
        style={{ background: 'radial-gradient(circle at 50% 50%, #ffffff 0%, #e8d8ff 40%, #b8a0ff 100%)' }}
        initial={{ clipPath: 'circle(0% at 50% 50%)', opacity: 0.95 }}
        animate={{
          clipPath: ['circle(0% at 50% 50%)', 'circle(0% at 50% 50%)', 'circle(180% at 50% 50%)'],
          opacity:  [0, 0, 1, 0],
        }}
        transition={{ duration: sec, ease: [0.7, 0, 0.3, 1], times: [0, 0.65, 0.92, 1] }}
      />
    </div>
  )
}

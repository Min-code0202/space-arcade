// 슬롯 reveal → 게임 시작 사이의 "차원이동(포탈 진입)" 전환 효과.
// 순수 CSS (transform / filter / clip-path) 기반 — Canvas/WebGL 없이 GPU 가속.
//
// 단계:
//   0~30%   : 화면 중앙에서 포탈(이중 회전 conic-gradient ring) FADE-IN + 빨려들어가는 zoom
//   30~70%  : hue-rotate + chromatic split (RGB shadow), 전체 살짝 진동 (shake)
//   70~100% : iris(clip-path circle)가 0%→150%로 확장 → 화이트아웃으로 게임 화면 노출
//
// 사용:
//   <PortalTransition durationMs={1200} onComplete={() => setPhase({ kind: 'playing', ... })} />
import { useEffect } from 'react'
import { motion } from 'framer-motion'

interface PortalTransitionProps {
  durationMs?: number          // 기본 1200ms — SlotReveal 종료 후 게임 mount까지 흡수
  onComplete?: () => void
}

export default function PortalTransition({
  durationMs = 1200,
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
      style={{ perspective: '800px' }}
    >
      {/* 1) 빨려들어가는 흡입 배경 (radial vignette + 진동) */}
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0, scale: 1 }}
        animate={{ opacity: [0, 1, 1, 0], scale: [1, 1.05, 1.1, 1.3] }}
        transition={{ duration: sec, ease: 'easeInOut', times: [0, 0.2, 0.7, 1] }}
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(60,20,120,0) 0%, rgba(40,10,80,0.5) 40%, rgba(10,4,30,0.95) 100%)',
        }}
      />

      {/* 2) 회전하는 conic 포탈 링 (외곽) */}
      <motion.div
        className="absolute left-1/2 top-1/2"
        style={{
          width: '40vmax', height: '40vmax',
          marginLeft: '-20vmax', marginTop: '-20vmax',
          borderRadius: '50%',
          background: `
            conic-gradient(from 0deg,
              #ff80ff, #80b0ff, #80ffd0, #ffe080, #ff80ff)
          `,
          filter: 'blur(18px) brightness(1.3) saturate(1.4)',
          mixBlendMode: 'screen',
        }}
        initial={{ opacity: 0, scale: 0.2, rotate: 0 }}
        animate={{
          opacity: [0, 0.85, 1, 0.6, 0],
          scale:   [0.2, 1, 1.6, 2.4, 3.2],
          rotate:  [0, 240, 540, 780, 1080],
        }}
        transition={{ duration: sec, ease: [0.45, 0, 0.55, 1], times: [0, 0.25, 0.55, 0.8, 1] }}
      />

      {/* 3) 안쪽 코어 (밝은 백색 동공 — 점점 확장하며 화이트아웃) */}
      <motion.div
        className="absolute left-1/2 top-1/2 rounded-full"
        style={{
          width: '8vmax', height: '8vmax',
          marginLeft: '-4vmax', marginTop: '-4vmax',
          background: 'radial-gradient(circle, #fff 0%, #fff 30%, rgba(255,255,255,0.4) 70%, transparent 100%)',
          boxShadow: '0 0 80px 20px rgba(200,160,255,0.7), 0 0 200px 60px rgba(255,255,255,0.4)',
          filter: 'blur(2px)',
        }}
        initial={{ opacity: 0, scale: 0 }}
        animate={{
          opacity: [0, 0.6, 1, 1, 0],
          scale:   [0, 1, 2, 6, 16],
        }}
        transition={{ duration: sec, ease: [0.6, 0, 0.4, 1], times: [0, 0.3, 0.55, 0.85, 1] }}
      />

      {/* 4) iris clip-path 화이트아웃 (마지막 단계에서 화면 전체를 흰빛으로 덮음) */}
      <motion.div
        className="absolute inset-0"
        style={{ background: '#fff' }}
        initial={{ clipPath: 'circle(0% at 50% 50%)', opacity: 0.95 }}
        animate={{
          clipPath: ['circle(0% at 50% 50%)', 'circle(0% at 50% 50%)', 'circle(160% at 50% 50%)'],
          opacity:  [0, 0, 1, 0],
        }}
        transition={{ duration: sec, ease: [0.7, 0, 0.3, 1], times: [0, 0.55, 0.85, 1] }}
      />

      {/* 5) chromatic streak — 짧은 RGB split 줄무늬 (전체 분위기 강화) */}
      <motion.div
        className="absolute inset-0"
        style={{
          background: `
            repeating-linear-gradient(90deg,
              rgba(255,80,80,0.0) 0px, rgba(255,80,80,0.0) 6px,
              rgba(120,200,255,0.18) 7px, rgba(120,200,255,0.18) 8px)
          `,
          mixBlendMode: 'screen',
        }}
        initial={{ opacity: 0, scaleX: 0.9 }}
        animate={{ opacity: [0, 0, 0.8, 0], scaleX: [0.9, 1.1, 1.4, 2] }}
        transition={{ duration: sec, ease: 'easeOut', times: [0, 0.3, 0.6, 1] }}
      />
    </div>
  )
}

// "우주 차원이동 웜홀" 전환 효과 — 안정 CSS 구현.
// 이전 WebGL(react-three-fiber) 시도는 GameCanvas와 GPU 컨텍스트 경합으로
// "THREE.WebGLRenderer: Context Lost" 빈발 → 검은 화면으로 떨어지는 문제 발생.
// 짧은 3초 transition을 위해 WebGL 컨텍스트를 매번 mount/unmount하는 비용이 너무 큼.
//
// 대신 CSS perspective + nested rotating rings + radial gradient + star particles로
// 웜홀 깊이감 표현. 모든 transform/opacity는 GPU 가속, 컨텍스트 누수 없음.
import { useEffect, useMemo } from 'react'
import { motion } from 'framer-motion'

interface PortalTransitionProps {
  durationMs?: number
  onComplete?: () => void
}

/** 별 점 box-shadow 문자열 — N개의 랜덤 위치 별 dot 한 번에 정의. */
function genStarShadow(count: number, seed: number): string {
  // mulberry32 seeded random
  let s = seed
  const rand = () => {
    s = (s + 0x6D2B79F5) | 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000
  }
  const shadows: string[] = []
  for (let i = 0; i < count; i++) {
    const x = Math.floor(rand() * 200 - 100)         // -100~100vw
    const y = Math.floor(rand() * 200 - 100)         // -100~100vh
    const size = rand() < 0.85 ? 1 : 2               // 대부분 1px
    const alpha = (rand() * 0.6 + 0.4).toFixed(2)
    shadows.push(`${x}vw ${y}vh 0 ${size}px rgba(255,255,255,${alpha})`)
  }
  return shadows.join(', ')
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

  // 별 셋 — 가까운/중간/먼 (parallax 효과)
  const starsNear = useMemo(() => genStarShadow(60,  0x12345),  [])
  const starsMid  = useMemo(() => genStarShadow(120, 0xabcde),  [])
  const starsFar  = useMemo(() => genStarShadow(200, 0x99887),  [])

  return (
    <div
      className="absolute inset-0 z-50 pointer-events-none overflow-hidden"
      style={{ background: '#02010a', perspective: '900px' }}
    >
      {/* 별 3 layer — 카메라 쪽으로 빨려들어가는 parallax */}
      <StarLayer shadow={starsFar}  scaleEnd={3.5} sec={sec} delay={0}     opacity={0.4} />
      <StarLayer shadow={starsMid}  scaleEnd={5.0} sec={sec} delay={0.05}  opacity={0.6} />
      <StarLayer shadow={starsNear} scaleEnd={8.0} sec={sec} delay={0.1}   opacity={0.85} />

      {/* 웜홀 링 — 5중 nested concentric, 각각 다른 회전 속도 + 색상 */}
      <Ring color="rgba(60,30,120,0.35)"  size="92vmin" rotateSpeed={1.0}  scaleStart={0.6}  scaleEnd={2.4}  delay={0}    sec={sec} blur={26} />
      <Ring color="rgba(120,60,180,0.40)" size="72vmin" rotateSpeed={-1.4} scaleStart={0.5}  scaleEnd={2.6}  delay={0.05} sec={sec} blur={20} />
      <Ring color="rgba(180,90,220,0.45)" size="54vmin" rotateSpeed={1.8}  scaleStart={0.4}  scaleEnd={2.8}  delay={0.1}  sec={sec} blur={16} />
      <Ring color="rgba(120,160,255,0.50)" size="38vmin" rotateSpeed={-2.2} scaleStart={0.3}  scaleEnd={3.0}  delay={0.15} sec={sec} blur={12} />
      <Ring color="rgba(180,220,255,0.55)" size="24vmin" rotateSpeed={2.6}  scaleStart={0.2}  scaleEnd={3.2}  delay={0.2}  sec={sec} blur={8} />

      {/* 웜홀 깊이 그라데이션 — 외곽은 어두운 보라, 중심은 밝은 시안/화이트 */}
      <div
        className="absolute inset-0"
        style={{
          background: `
            radial-gradient(circle at 50% 50%,
              rgba(255,255,255,0.0) 0%,
              rgba(180,140,255,0.15) 18%,
              rgba(80,40,160,0.45) 45%,
              rgba(20,8,50,0.85) 75%,
              rgba(2,1,8,1) 100%)
          `,
        }}
      />

      {/* 중심 코어 — 작게 시작해서 점점 폭발적으로 커지며 화이트아웃 */}
      <motion.div
        className="absolute left-1/2 top-1/2 rounded-full"
        style={{
          width: '6vmin', height: '6vmin',
          marginLeft: '-3vmin', marginTop: '-3vmin',
          background: 'radial-gradient(circle, #ffffff 0%, #d8c8ff 35%, rgba(180,140,255,0.4) 70%, transparent 100%)',
          boxShadow: '0 0 80px 24px rgba(200,160,255,0.7), 0 0 200px 60px rgba(120,80,220,0.4)',
          willChange: 'transform, opacity',
        }}
        initial={{ opacity: 0, scale: 0.3 }}
        animate={{
          opacity: [0, 0.6, 1, 1, 0.95, 0],
          scale:   [0.3, 1, 2, 5, 14, 30],
        }}
        transition={{
          duration: sec, ease: [0.55, 0, 0.45, 1],
          times: [0, 0.18, 0.4, 0.65, 0.88, 1],
        }}
      />

      {/* iris clip-path 화이트아웃 — 마지막 0.65~1.0 구간 */}
      <motion.div
        className="absolute inset-0"
        style={{
          background: 'radial-gradient(circle at 50% 50%, #ffffff 0%, #e8d8ff 50%, #b8a0ff 100%)',
          willChange: 'clip-path, opacity',
        }}
        initial={{ clipPath: 'circle(0% at 50% 50%)', opacity: 0 }}
        animate={{
          clipPath: ['circle(0% at 50% 50%)', 'circle(0% at 50% 50%)', 'circle(180% at 50% 50%)'],
          opacity:  [0, 0, 1, 0],
        }}
        transition={{
          duration: sec, ease: [0.7, 0, 0.3, 1],
          times: [0, 0.65, 0.92, 1],
        }}
      />
    </div>
  )
}

/** 별 layer — single 1×1 div + box-shadow trick으로 수백개 별을 한 element로 그림. */
function StarLayer({
  shadow, scaleEnd, sec, delay, opacity,
}: { shadow: string; scaleEnd: number; sec: number; delay: number; opacity: number }) {
  return (
    <motion.div
      className="absolute left-1/2 top-1/2"
      style={{
        width: 1, height: 1,
        marginLeft: -0.5, marginTop: -0.5,
        boxShadow: shadow,
        willChange: 'transform, opacity',
      }}
      initial={{ scale: 1, opacity: 0 }}
      animate={{
        scale: [1, scaleEnd],
        opacity: [0, opacity, opacity, 0],
      }}
      transition={{
        duration: sec, ease: 'easeIn',
        delay: delay,
        times: [0, 0.1, 0.85, 1],
      }}
    />
  )
}

/** 회전 + 확대되는 링 — radial-gradient ring shape으로 웜홀 turbulence 표현. */
function Ring({
  color, size, rotateSpeed, scaleStart, scaleEnd, delay, sec, blur,
}: {
  color: string; size: string; rotateSpeed: number;
  scaleStart: number; scaleEnd: number; delay: number; sec: number; blur: number;
}) {
  return (
    <motion.div
      className="absolute left-1/2 top-1/2 rounded-full"
      style={{
        width: size, height: size,
        marginLeft: `calc(${size} / -2)`, marginTop: `calc(${size} / -2)`,
        // 링 셰이프 — 중심은 투명, 둘레만 색
        background: `radial-gradient(circle, transparent 38%, ${color} 50%, transparent 62%)`,
        filter: `blur(${blur}px)`,
        mixBlendMode: 'screen',
        willChange: 'transform, opacity',
      }}
      initial={{ scale: scaleStart, rotate: 0, opacity: 0 }}
      animate={{
        scale: [scaleStart, scaleEnd],
        rotate: [0, rotateSpeed * 360],
        opacity: [0, 0.85, 0.95, 0.6, 0],
      }}
      transition={{
        duration: sec, ease: [0.4, 0.05, 0.6, 1],
        delay,
        times: [0, 0.18, 0.45, 0.78, 1],
      }}
    />
  )
}

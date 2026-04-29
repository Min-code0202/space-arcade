import { motion } from 'framer-motion'
import { useEffect } from 'react'

// 게임별 아이콘/색 매핑 — GAME_LOAD payload의 gameType과 1:1
const GAME_META: Record<string, { icon: string; color: string; ko: string }> = {
  BULLET_DODGE:        { icon: '💣', color: '#ff6b6b', ko: '총알 피하기' },
  MZ_TYPING:           { icon: '⌨️', color: '#a0d8f0', ko: 'MZ 타자' },
  WORD_MEMORY:         { icon: '🧠', color: '#c0a8ff', ko: '단어 외우기' },
  CARROT_RAID:         { icon: '🥕', color: '#ffa040', ko: '두더지 게임' },
  PLUM_BLOSSOM_SLASH:  { icon: '🌸', color: '#ff80c0', ko: '매화일섬' },
  DASH_DASH:           { icon: '🎯', color: '#ffe080', ko: '대쉬대쉬' },
  IN_THE_HEXAGON:      { icon: '🔷', color: '#80b0ff', ko: '인더헥사곤' },
  BUBBLE_BOOM:         { icon: '🎈', color: '#80ffd0', ko: '풍선 터트리기' },
  MIRROR_TYPING:       { icon: '🪞', color: '#d0d0d0', ko: '거울 타자' },
}

const POOL = Object.entries(GAME_META).map(([type, m]) => ({ type, ...m }))

interface SlotRevealProps {
  gameType: string                // 최종 착지 게임 타입
  gameTitle?: string              // 부제 (DB title)
  onComplete?: () => void          // 애니 종료 콜백 (선택)
  durationMs?: number              // 회전 시간 (기본 2800)
}

export default function SlotReveal({
  gameType,
  gameTitle,
  onComplete,
  durationMs = 2800,
}: SlotRevealProps) {
  const final = GAME_META[gameType] ?? { icon: '🎮', color: '#ffffff', ko: gameType }

  useEffect(() => {
    if (!onComplete) return
    const t = setTimeout(onComplete, durationMs + 800)  // 착지 후 0.8s 호흡
    return () => clearTimeout(t)
  }, [onComplete, durationMs])

  return (
    <div className="flex flex-col items-center justify-center gap-8">
      <p className="text-white/40 tracking-widest text-sm uppercase">다음 게임</p>

      <div className="flex gap-4">
        <Reel finalIcon={final.icon} delayMs={0}   durationMs={durationMs} />
        <Reel finalIcon={final.icon} delayMs={250} durationMs={durationMs + 200} />
        <Reel finalIcon={final.icon} delayMs={500} durationMs={durationMs + 400} />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: (durationMs + 600) / 1000, duration: 0.4 }}
        className="flex flex-col items-center gap-2"
      >
        <p className="text-4xl font-bold" style={{ color: final.color }}>
          {final.ko}
        </p>
        {gameTitle && gameTitle !== final.ko && (
          <p className="text-white/50 text-sm">{gameTitle}</p>
        )}
      </motion.div>
    </div>
  )
}

// ── 단일 릴 (수직 strip 회전) ─────────────────────────────
const ITEM_HEIGHT = 96
const STRIP_REPEAT = 14

function Reel({
  finalIcon,
  delayMs,
  durationMs,
}: { finalIcon: string; delayMs: number; durationMs: number }) {
  // 충분히 긴 strip + 마지막 칸을 finalIcon으로
  const strip = Array.from({ length: STRIP_REPEAT })
    .flatMap(() => POOL.map((p) => p.icon))
    .concat([finalIcon])

  const targetY = -(strip.length - 1) * ITEM_HEIGHT

  return (
    <div
      style={{
        width: 96, height: ITEM_HEIGHT, overflow: 'hidden',
        background: 'linear-gradient(180deg, rgba(40,30,60,0.95), rgba(20,16,32,0.98))',
        border: '2px solid rgba(170,140,255,0.4)',
        borderRadius: 12,
        boxShadow: 'inset 0 0 24px rgba(0,0,0,0.6), 0 0 20px rgba(120,80,255,0.3)',
        position: 'relative',
      }}
    >
      <motion.div
        initial={{ y: 0 }}
        animate={{ y: targetY }}
        transition={{
          delay: delayMs / 1000,
          duration: durationMs / 1000,
          ease: [0.18, 0.95, 0.22, 1],   // 강한 ease-out
        }}
        style={{ display: 'flex', flexDirection: 'column' }}
      >
        {strip.map((icon, i) => (
          <div
            key={i}
            style={{
              height: ITEM_HEIGHT,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 56,
            }}
          >
            {icon}
          </div>
        ))}
      </motion.div>

      {/* 가운데 강조 라인 (slot 윈도우 표시) */}
      <div
        style={{
          position: 'absolute', inset: 0,
          background: 'linear-gradient(180deg, rgba(0,0,0,0.5) 0%, transparent 30%, transparent 70%, rgba(0,0,0,0.5) 100%)',
          pointerEvents: 'none',
        }}
      />
    </div>
  )
}

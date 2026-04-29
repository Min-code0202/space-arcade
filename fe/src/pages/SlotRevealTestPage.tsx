// TEMPORARY — SlotReveal 로컬 검증용. 확인 후 이 파일 + App.tsx의 두 라우트 삭제.
// 접근:
//   localhost:5173/test/slot-reveal       — 누끼 OFF (원본 dark purple bg)
//   localhost:5173/test/slot-reveal/nuki  — 누끼 ON (투명 bg)
import { useState } from 'react'
import { Link } from 'react-router-dom'
import SlotReveal, { slotIconUrl, type SlotIconVariant } from '../components/SlotReveal'

const GAME_TYPES = [
  'BULLET_DODGE',
  'MZ_TYPING',
  'WORD_MEMORY',
  'CARROT_RAID',
  'PLUM_BLOSSOM_SLASH',
  'DASH_DASH',
  'IN_THE_HEXAGON',
  'BUBBLE_BOOM',
  'MIRROR_TYPING',
  'UNKNOWN_FALLBACK',
] as const

const FILE_OF: Record<string, string> = {
  BULLET_DODGE:       'bullet_dodge',
  MZ_TYPING:          'mz_typing',
  WORD_MEMORY:        'word_memory',
  CARROT_RAID:        'carrot_raid',
  PLUM_BLOSSOM_SLASH: 'plum_blossom_slash',
  DASH_DASH:          'dash_dash',
  IN_THE_HEXAGON:     'in_the_hexagon',
  BUBBLE_BOOM:        'bubble_boom',
  MIRROR_TYPING:      'mirror_typing',
}

interface Props {
  variant?: SlotIconVariant
}

export default function SlotRevealTestPage({ variant = 'default' }: Props) {
  const [gameType, setGameType] = useState<string>('DASH_DASH')
  const [duration, setDuration] = useState<number>(2500)
  const [runId, setRunId] = useState<number>(0)
  const [completed, setCompleted] = useState<boolean>(false)

  const replay = (next?: string) => {
    if (next) setGameType(next)
    setCompleted(false)
    setRunId((n) => n + 1)
  }

  const variantLabel = variant === 'nuki' ? '누끼 ON (transparent)' : '누끼 OFF (original bg)'
  const variantColor = variant === 'nuki' ? '#80ff80' : '#ffd060'

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'radial-gradient(ellipse at center, #1a0f33 0%, #06030f 70%)',
        color: '#fff',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div
        style={{
          padding: '12px 20px',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
          display: 'flex',
          gap: 12,
          alignItems: 'center',
          flexWrap: 'wrap',
          fontSize: 12,
        }}
      >
        <strong style={{ color: variantColor }}>SlotReveal Test — {variantLabel} (TEMPORARY)</strong>
        <span style={{ opacity: 0.6 }}>|</span>
        <Link
          to={variant === 'nuki' ? '/test/slot-reveal' : '/test/slot-reveal/nuki'}
          style={{
            padding: '4px 10px',
            background: 'rgba(255,255,255,0.12)',
            color: '#fff',
            border: '1px solid rgba(255,255,255,0.3)',
            borderRadius: 4,
            textDecoration: 'none',
            fontSize: 11,
          }}
        >
          ↔ {variant === 'nuki' ? '누끼 OFF로 보기' : '누끼 ON으로 보기'}
        </Link>
        <span style={{ opacity: 0.6 }}>|</span>
        <label>
          duration:&nbsp;
          <input
            type="number"
            min={500}
            max={6000}
            step={100}
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            style={{ width: 70, padding: '2px 6px' }}
          />
          ms
        </label>
        <button
          onClick={() => replay()}
          style={{
            padding: '4px 12px',
            background: '#ffd060',
            color: '#000',
            border: 'none',
            borderRadius: 4,
            cursor: 'pointer',
            fontWeight: 700,
          }}
        >
          ▶ Replay
        </button>
        <span style={{ opacity: 0.6 }}>|</span>
        {GAME_TYPES.map((t) => (
          <button
            key={t}
            onClick={() => replay(t)}
            style={{
              padding: '4px 10px',
              background: t === gameType ? '#a080ff' : 'rgba(255,255,255,0.08)',
              color: '#fff',
              border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: 11,
            }}
          >
            {t}
          </button>
        ))}
        <span style={{ marginLeft: 'auto', opacity: 0.6 }}>
          onComplete:{' '}
          <strong style={{ color: completed ? '#80ff80' : '#ff8080' }}>
            {completed ? 'fired' : 'pending'}
          </strong>
        </span>
      </div>

      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <SlotReveal
          key={`${runId}-${variant}`}
          gameType={gameType}
          gameTitle={`${gameType} (test title)`}
          durationMs={duration}
          onComplete={() => setCompleted(true)}
          iconVariant={variant}
        />
      </div>

      {/* 9개 아이콘 한 눈에 보기 (정적, 도트 정합성 + 누끼 검수용) */}
      <div
        style={{
          padding: '12px 20px',
          borderTop: '1px solid rgba(255,255,255,0.1)',
          display: 'flex',
          gap: 12,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <span style={{ fontSize: 11, opacity: 0.6, marginRight: 8 }}>
          아이콘 일람 ({variant}, 96px):
        </span>
        {GAME_TYPES.filter((t) => t !== 'UNKNOWN_FALLBACK').map((t) => (
          <div key={t} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
            <div
              style={{
                width: 96, height: 96,
                background: 'linear-gradient(180deg, rgba(40,30,60,0.95), rgba(20,16,32,0.98))',
                border: '2px solid rgba(170,140,255,0.4)',
                borderRadius: 12,
                boxShadow: 'inset 0 0 24px rgba(0,0,0,0.6), 0 0 20px rgba(120,80,255,0.3)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
            >
              <img
                src={slotIconUrl(FILE_OF[t], variant)}
                alt={t}
                width={80}
                height={80}
                style={{ imageRendering: 'pixelated', objectFit: 'contain' }}
              />
            </div>
            <span style={{ fontSize: 9, opacity: 0.5 }}>{t}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

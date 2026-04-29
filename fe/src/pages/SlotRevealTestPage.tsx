// TEMPORARY — SlotReveal 로컬 검증용. 확인 후 이 파일과 App.tsx의 /test/slot-reveal 라우트 삭제.
import { useState } from 'react'
import SlotReveal from '../components/SlotReveal'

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

export default function SlotRevealTestPage() {
  const [gameType, setGameType] = useState<string>('DASH_DASH')
  const [duration, setDuration] = useState<number>(2800)
  const [runId, setRunId] = useState<number>(0)
  const [completed, setCompleted] = useState<boolean>(false)

  const replay = (next?: string) => {
    if (next) setGameType(next)
    setCompleted(false)
    setRunId((n) => n + 1)
  }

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
        <strong style={{ color: '#ffd060' }}>SlotReveal Test (TEMPORARY)</strong>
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
          onComplete: <strong style={{ color: completed ? '#80ff80' : '#ff8080' }}>{completed ? 'fired' : 'pending'}</strong>
        </span>
      </div>

      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <SlotReveal
          key={runId}
          gameType={gameType}
          gameTitle={`${gameType} (test title)`}
          durationMs={duration}
          onComplete={() => setCompleted(true)}
        />
      </div>
    </div>
  )
}

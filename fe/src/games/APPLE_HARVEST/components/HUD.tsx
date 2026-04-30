interface HUDProps {
  remainingMs: number
  removedCount: number
  totalCount: number
}

/** 상단 HUD — 남은 시간 + 제거한 사과 수 + 진행도 바. */
export function HUD({ remainingMs, removedCount, totalCount }: HUDProps) {
  const sec = Math.max(0, Math.ceil(remainingMs / 1000))
  const isUrgent = sec <= 10
  const progressPct = totalCount > 0 ? (removedCount / totalCount) * 100 : 0

  return (
    <div style={{
      position: 'absolute', top: 0, left: 0, right: 0,
      padding: '12px 18px',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      gap: 16,
      background: 'linear-gradient(180deg, rgba(0,0,0,0.5), rgba(0,0,0,0))',
      pointerEvents: 'none',
      zIndex: 10,
    }}>
      <div style={{
        display: 'flex', alignItems: 'baseline', gap: 8,
        fontFamily: 'monospace',
        color: isUrgent ? '#ff6060' : '#ffe080',
        textShadow: '0 2px 4px rgba(0,0,0,0.6)',
      }}>
        <span style={{ fontSize: 12, opacity: 0.7, letterSpacing: 2 }}>TIME</span>
        <span style={{
          fontSize: 28, fontWeight: 800,
          animation: isUrgent ? 'applePulse 0.8s ease-in-out infinite' : 'none',
        }}>{sec}s</span>
      </div>

      {/* 진행도 바 */}
      <div style={{
        flex: 1, maxWidth: 360, height: 14,
        background: 'rgba(0,0,0,0.4)',
        borderRadius: 999,
        overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.15)',
      }}>
        <div style={{
          width: `${progressPct}%`,
          height: '100%',
          background: 'linear-gradient(90deg, #80ff80, #40c040)',
          transition: 'width 200ms ease-out',
        }} />
      </div>

      <div style={{
        display: 'flex', alignItems: 'baseline', gap: 8,
        fontFamily: 'monospace',
        color: '#fff',
        textShadow: '0 2px 4px rgba(0,0,0,0.6)',
      }}>
        <span style={{ fontSize: 12, opacity: 0.7, letterSpacing: 2 }}>APPLES</span>
        <span style={{ fontSize: 28, fontWeight: 800, color: '#80ff80' }}>{removedCount}</span>
        <span style={{ fontSize: 14, opacity: 0.6 }}>/ {totalCount}</span>
      </div>

      <style>{`
        @keyframes applePulse {
          0%, 100% { transform: scale(1); }
          50%      { transform: scale(1.15); }
        }
      `}</style>
    </div>
  )
}

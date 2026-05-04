import { PHASE_COUNT } from '../game/targetSequence'
import { FONT_DISPLAY, FONT_NUMERIC, COLOR, SHADOW_TEXT } from '../tokens'

interface HUDProps {
  remainingMs: number
  removedCount: number
  totalCount: number
  currentTarget: number
  currentPhase: number
  phaseRemainingMs: number
  totalElapsedMs: number
  totalDurationMs: number
}

export function HUD({
  remainingMs,
  removedCount,
  totalCount,
  currentTarget,
  currentPhase,
  phaseRemainingMs,
  totalElapsedMs: _totalElapsedMs,
  totalDurationMs,
}: HUDProps) {
  const sec = Math.max(0, Math.ceil(remainingMs / 1000))
  const isUrgent = sec <= 10
  const phaseSec = Math.max(0, Math.ceil(phaseRemainingMs / 1000))
  const phaseTransitionWarn = phaseSec <= 3 && currentPhase < PHASE_COUNT - 1

  return (
    <div style={{
      position: 'absolute', top: 0, left: 0, right: 0,
      padding: '14px 22px',
      display: 'grid',
      gridTemplateColumns: 'auto 1fr auto',
      alignItems: 'center',
      gap: 18,
      background: 'linear-gradient(180deg, rgba(8,4,4,0.78), rgba(0,0,0,0))',
      pointerEvents: 'none', zIndex: 10,
    }}>
      {/* 좌: TEMPUS (시간) */}
      <div style={{
        display: 'flex', alignItems: 'baseline', gap: 8,
        color: isUrgent ? COLOR.bloodHi : COLOR.amber,
        textShadow: SHADOW_TEXT,
      }}>
        <span style={{
          fontFamily: FONT_DISPLAY,
          fontSize: 11, opacity: 0.75, letterSpacing: 4,
        }}>TEMPUS</span>
        <span style={{
          fontFamily: FONT_NUMERIC,
          fontSize: 32, fontWeight: 700,
          animation: isUrgent ? 'vialPulse 0.8s ease-in-out infinite' : 'none',
        }}>{sec}s</span>
      </div>

      {/* 중앙: 현재 TARGET + 페이즈 진행도 (3 chunk) */}
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
      }}>
        {/* TARGET 큼직 표시 */}
        <div style={{
          display: 'flex', alignItems: 'baseline', gap: 10,
          color: COLOR.parchment,
          textShadow: '0 0 12px rgba(212,160,106,0.6), 0 2px 4px rgba(0,0,0,0.9)',
          animation: phaseTransitionWarn ? 'targetWarn 0.5s ease-in-out infinite' : 'none',
        }}>
          <span style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 12, opacity: 0.75, letterSpacing: 3,
          }}>SUMMA</span>
          <span style={{
            fontFamily: FONT_NUMERIC,
            fontSize: 38, fontWeight: 700,
            color: COLOR.amberHi,
          }}>{currentTarget}</span>
          <span style={{
            fontFamily: FONT_DISPLAY,
            fontSize: 11, opacity: 0.65,
          }}>dram</span>
        </div>

        {/* 페이즈 진행도 — 3 chunk + 현재 페이즈만 채워짐 */}
        <div style={{
          display: 'flex', gap: 4,
          width: 280,
        }}>
          {Array.from({ length: PHASE_COUNT }).map((_, i) => {
            const filledRatio = i < currentPhase ? 1
              : i > currentPhase ? 0
              : 1 - (phaseRemainingMs / (totalDurationMs / PHASE_COUNT))
            return (
              <div key={i} style={{
                flex: 1, height: 8,
                background: 'rgba(0,0,0,0.6)',
                borderRadius: 2,
                border: `1px solid ${i === currentPhase ? 'rgba(255,208,96,0.6)' : 'rgba(212,160,106,0.25)'}`,
                overflow: 'hidden',
                boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.6)',
              }}>
                <div style={{
                  width: `${Math.max(0, Math.min(1, filledRatio)) * 100}%`,
                  height: '100%',
                  background: i === currentPhase
                    ? 'linear-gradient(90deg, #c87830, #ffd060)'
                    : 'linear-gradient(90deg, #5a3018, #8a5828)',
                  transition: 'width 200ms ease-out',
                  boxShadow: i === currentPhase ? '0 0 6px rgba(255,208,96,0.6)' : 'none',
                }} />
              </div>
            )
          })}
        </div>
      </div>

      {/* 우: REMEDIA (조제 수) */}
      <div style={{
        display: 'flex', alignItems: 'baseline', gap: 8,
        color: COLOR.cream,
        textShadow: SHADOW_TEXT,
      }}>
        <span style={{
          fontFamily: FONT_DISPLAY,
          fontSize: 11, opacity: 0.75, letterSpacing: 4,
        }}>REMEDIA</span>
        <span style={{
          fontFamily: FONT_NUMERIC,
          fontSize: 32, fontWeight: 700,
          color: COLOR.amber,
        }}>{removedCount}</span>
        <span style={{
          fontFamily: FONT_NUMERIC,
          fontSize: 12, opacity: 0.55,
        }}>/ {totalCount}</span>
      </div>

      <style>{`
        @keyframes vialPulse {
          0%, 100% { transform: scale(1); }
          50%      { transform: scale(1.15); }
        }
        @keyframes targetWarn {
          0%, 100% { transform: scale(1);   }
          50%      { transform: scale(1.06); color: #ff6060; }
        }
      `}</style>
    </div>
  )
}

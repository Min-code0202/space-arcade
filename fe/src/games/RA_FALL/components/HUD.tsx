import { FONT_DISPLAY, FONT_NUMERIC, COLOR, SHADOW_TEXT } from '../tokens'

interface HUDProps {
  remainingMs: number
  score: number
  combo: number
}

export function HUD({ remainingMs, score, combo }: HUDProps) {
  const sec = Math.max(0, Math.ceil(remainingMs / 1000))
  const isUrgent = sec <= 10
  return (
    <div style={{
      position: 'absolute', top: 0, left: 0, right: 0,
      padding: '14px 22px',
      display: 'grid',
      gridTemplateColumns: 'auto 1fr auto',
      alignItems: 'center',
      gap: 18,
      background: 'linear-gradient(180deg, rgba(20,12,4,0.78), rgba(0,0,0,0))',
      pointerEvents: 'none', zIndex: 10,
    }}>
      {/* 좌: TEMPUS */}
      <div style={{
        display: 'flex', alignItems: 'baseline', gap: 8,
        color: isUrgent ? COLOR.blood : COLOR.gold,
        textShadow: SHADOW_TEXT,
      }}>
        <span style={{ fontFamily: FONT_DISPLAY, fontSize: 11, opacity: 0.75, letterSpacing: 4 }}>TEMPUS</span>
        <span style={{
          fontFamily: FONT_NUMERIC, fontSize: 32, fontWeight: 700,
          animation: isUrgent ? 'raPulse 0.8s ease-in-out infinite' : 'none',
        }}>{sec}s</span>
      </div>

      {/* 중앙: 콤보 */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
        color: COLOR.papyrusHi, textShadow: SHADOW_TEXT,
      }}>
        <span style={{ fontFamily: FONT_DISPLAY, fontSize: 12, opacity: 0.75, letterSpacing: 3 }}>COMBO</span>
        <span style={{
          fontFamily: FONT_NUMERIC, fontSize: combo >= 5 ? 36 : 28, fontWeight: 700,
          color: combo >= 5 ? COLOR.goldHi : COLOR.gold,
          transition: 'all 200ms ease-out',
          textShadow: combo >= 5 ? '0 0 16px rgba(255,216,107,0.7)' : SHADOW_TEXT,
        }}>×{combo}</span>
      </div>

      {/* 우: SCORE */}
      <div style={{
        display: 'flex', alignItems: 'baseline', gap: 8,
        color: COLOR.papyrus, textShadow: SHADOW_TEXT,
      }}>
        <span style={{ fontFamily: FONT_DISPLAY, fontSize: 11, opacity: 0.75, letterSpacing: 4 }}>SCORE</span>
        <span style={{ fontFamily: FONT_NUMERIC, fontSize: 32, fontWeight: 700, color: COLOR.goldHi }}>
          {score.toLocaleString()}
        </span>
      </div>

      <style>{`
        @keyframes raPulse {
          0%, 100% { transform: scale(1); }
          50%      { transform: scale(1.15); }
        }
      `}</style>
    </div>
  )
}

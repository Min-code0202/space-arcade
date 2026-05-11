import { FONT_DISPLAY, FONT_NUMERIC, COLOR } from '../tokens'

interface CountdownProps { label: string | null }

export function Countdown({ label }: CountdownProps) {
  if (!label) return null
  const isGo = label === '시작'
  return (
    <div key={label} style={{
      position: 'absolute', top: '20%', left: '50%',
      transform: 'translate(-50%, -50%)',
      fontFamily: isGo ? FONT_DISPLAY : FONT_NUMERIC,
      fontSize: isGo ? 84 : 120,
      fontWeight: isGo ? 900 : 700,
      letterSpacing: isGo ? 8 : 0,
      color: isGo ? COLOR.gold : COLOR.blood,
      background: 'rgba(20,12,4,0.7)',
      padding: '8px 36px',
      borderRadius: 4,
      border: `2px solid ${COLOR.gold}`,
      textShadow: '0 4px 12px rgba(0,0,0,0.9), 0 0 24px rgba(212,170,90,0.4)',
      animation: 'raCountdownPulse 1s ease-out forwards',
      zIndex: 30,
      pointerEvents: 'none',
    }}>
      {label}
      <style>{`
        @keyframes raCountdownPulse {
          0%   { transform: translate(-50%, -50%) scale(1.4); opacity: 0; }
          30%  { transform: translate(-50%, -50%) scale(1);   opacity: 1; }
          100% { transform: translate(-50%, -50%) scale(1);   opacity: 1; }
        }
      `}</style>
    </div>
  )
}

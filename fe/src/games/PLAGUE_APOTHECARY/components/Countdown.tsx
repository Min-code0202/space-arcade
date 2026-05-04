interface CountdownProps {
  label: string | null
}

export function Countdown({ label }: CountdownProps) {
  if (!label) return null
  const isGo = label === '시작'

  return (
    <div key={label} style={{
      position: 'absolute', top: '20%', left: '50%',
      transform: 'translate(-50%, -50%)',
      fontFamily: "'Cinzel', Georgia, serif",
      fontSize: isGo ? 84 : 120,
      fontWeight: 900,
      letterSpacing: isGo ? 8 : 0,
      color: isGo ? '#d4a06a' : '#e53e3e',
      background: 'rgba(8,4,4,0.7)',
      padding: '8px 36px',
      borderRadius: 4,
      border: '2px solid rgba(212,160,106,0.5)',
      textShadow: '0 4px 12px rgba(0,0,0,0.9), 0 0 24px rgba(212,160,106,0.4)',
      animation: 'plagueCountdownPulse 1s ease-out forwards',
      zIndex: 30,
      pointerEvents: 'none',
    }}>
      {label}
      <style>{`
        @keyframes plagueCountdownPulse {
          0%   { transform: translate(-50%, -50%) scale(1.4); opacity: 0; }
          30%  { transform: translate(-50%, -50%) scale(1);   opacity: 1; }
          100% { transform: translate(-50%, -50%) scale(1);   opacity: 1; }
        }
      `}</style>
    </div>
  )
}

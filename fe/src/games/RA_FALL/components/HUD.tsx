import { useEffect, useRef, useState } from 'react'
import { FONT_DISPLAY, FONT_NUMERIC, COLOR, SHADOW_TEXT } from '../tokens'

interface HUDProps {
  remainingMs: number
  score: number
  combo: number
}

export function HUD({ remainingMs, score, combo }: HUDProps) {
  const sec = Math.max(0, Math.ceil(remainingMs / 1000))
  const isUrgent = sec <= 10

  // 콤보가 변할 때마다 key 증가 → CSS animation 재실행 (펄스).
  // 콤보 감소(=miss로 1로 reset)면 'broken' 모드 — red flash 320ms.
  const [comboKey, setComboKey] = useState(0)
  const [comboBroken, setComboBroken] = useState(false)
  const prevComboRef = useRef(combo)
  useEffect(() => {
    if (combo !== prevComboRef.current) {
      const prev = prevComboRef.current
      prevComboRef.current = combo
      if (combo > 0) setComboKey((k) => (k + 1) & 0xffff)
      if (combo < prev && prev >= 2) {
        setComboBroken(true)
        const id = window.setTimeout(() => setComboBroken(false), 360)
        return () => clearTimeout(id)
      }
    }
  }, [combo])

  // 점수가 변할 때마다 key 증가 → 살짝 bounce.
  const [scoreKey, setScoreKey] = useState(0)
  const prevScoreRef = useRef(score)
  useEffect(() => {
    if (score !== prevScoreRef.current) {
      prevScoreRef.current = score
      setScoreKey((k) => (k + 1) & 0xffff)
    }
  }, [score])

  return (
    <div style={{
      position: 'absolute', top: 0, left: 0, right: 0,
      padding: '14px 22px',
      display: 'grid',
      // 좌: TEMPUS, 중앙: SCORE(메인), 우: COMBO + MuteToggle용 여유.
      // 이전엔 우측에 SCORE라 MuteToggle과 겹침. SCORE 중앙으로 옮겨서 시인성 + 충돌 해소.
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

      {/* 중앙: SCORE (메인) */}
      <div style={{
        display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 10,
        color: COLOR.papyrus, textShadow: SHADOW_TEXT,
      }}>
        <span style={{ fontFamily: FONT_DISPLAY, fontSize: 12, opacity: 0.75, letterSpacing: 4 }}>SCORE</span>
        <span
          key={`score-${scoreKey}`}
          style={{
            fontFamily: FONT_NUMERIC, fontSize: 38, fontWeight: 700, color: COLOR.goldHi,
            display: 'inline-block',
            animation: 'raScoreBump 240ms ease-out both',
            transformOrigin: 'center',
            textShadow: '0 0 16px rgba(255,216,107,0.45), ' + SHADOW_TEXT,
          }}
        >
          {score.toLocaleString()}
        </span>
      </div>

      {/* 우: COMBO (작게) — MuteToggle을 위해 우측 여유 padding 확보 */}
      <div style={{
        display: 'flex', alignItems: 'baseline', gap: 8,
        color: COLOR.papyrusHi, textShadow: SHADOW_TEXT,
        paddingRight: 56,  // MuteToggle 자리 비움
      }}>
        <span style={{ fontFamily: FONT_DISPLAY, fontSize: 11, opacity: 0.75, letterSpacing: 3 }}>COMBO</span>
        <span
          key={`combo-${comboKey}`}
          style={{
            fontFamily: FONT_NUMERIC, fontSize: combo >= 5 ? 30 : 26, fontWeight: 700,
            color: comboBroken ? COLOR.blood
                 : combo >= 8 ? COLOR.goldHi
                 : combo >= 5 ? COLOR.gold
                 : COLOR.papyrus,
            transition: 'font-size 200ms ease-out, color 320ms ease-out',
            textShadow: combo >= 5 ? '0 0 16px rgba(255,216,107,0.7)' : SHADOW_TEXT,
            display: 'inline-block',
            animation: comboBroken
              ? 'raComboBreak 360ms ease-out both'
              : combo > 0 ? 'raComboPulse 320ms cubic-bezier(0.2, 0.9, 0.3, 1.3) both' : 'none',
            transformOrigin: 'center',
          }}
        >×{combo}</span>
      </div>

      <style>{`
        @keyframes raPulse {
          0%, 100% { transform: scale(1); }
          50%      { transform: scale(1.15); }
        }
        @keyframes raComboPulse {
          0%   { transform: scale(1.45); filter: brightness(1.6); }
          100% { transform: scale(1);    filter: brightness(1); }
        }
        @keyframes raComboBreak {
          0%   { transform: scale(0.7); filter: brightness(0.6); }
          40%  { transform: scale(1.1); }
          100% { transform: scale(1);   filter: brightness(1); }
        }
        @keyframes raScoreBump {
          0%   { transform: scale(1.18); }
          100% { transform: scale(1); }
        }
      `}</style>
    </div>
  )
}

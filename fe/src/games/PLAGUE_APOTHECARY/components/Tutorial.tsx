import { FONT_DISPLAY, FONT_NUMERIC, COLOR, PANEL_BG, PANEL_BORDER } from '../tokens'

interface TutorialProps {
  targetSequence: number[]
}

export function Tutorial({ targetSequence }: TutorialProps) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16,
      background: PANEL_BG,
      padding: '22px 30px',
      maxWidth: 540,
      border: `1px solid ${PANEL_BORDER}`,
      borderRadius: 8,
      boxShadow: '0 0 32px rgba(0,0,0,0.7)',
    }}>
      <div style={{
        fontFamily: FONT_DISPLAY,
        fontSize: 22, fontWeight: 800,
        letterSpacing: 4,
        color: COLOR.amber,
        textShadow: '0 2px 4px rgba(0,0,0,0.8)',
        textAlign: 'center',
      }}>
        ◆ ARS APOTHECARII ◆
      </div>

      <div style={{
        textAlign: 'center', lineHeight: 1.6,
        fontSize: 14, color: COLOR.cream,
        fontFamily: FONT_DISPLAY,
      }}>
        드래그로 사각형 영역을 골라 약병의 합이<br/>
        <b style={{ color: COLOR.amberHi }}>TARGET dram</b>이 되면 처방이 완성됩니다.
      </div>

      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '8px 14px',
        background: 'rgba(40,22,14,0.6)',
        border: `1px solid ${PANEL_BORDER}`,
        borderRadius: 6,
      }}>
        <span style={{
          fontFamily: FONT_DISPLAY,
          fontSize: 11, letterSpacing: 3, color: COLOR.amber,
        }}>
          TARGET
        </span>
        {targetSequence.map((t, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{
              fontFamily: FONT_NUMERIC,
              fontSize: 20, fontWeight: 700, color: COLOR.amberHi,
              minWidth: 24, textAlign: 'center',
              textShadow: '0 0 10px rgba(255,208,96,0.5)',
            }}>{t}</div>
            {i < targetSequence.length - 1 && (
              <span style={{ color: 'rgba(212,160,106,0.45)' }}>→</span>
            )}
          </div>
        ))}
      </div>

      <div style={{
        fontFamily: FONT_DISPLAY,
        fontSize: 12, color: 'rgba(245,230,200,0.6)',
        letterSpacing: 1,
      }}>
        20초마다 TARGET 변경 · 60초 안에 최대한 많은 처방 조제
      </div>
    </div>
  )
}

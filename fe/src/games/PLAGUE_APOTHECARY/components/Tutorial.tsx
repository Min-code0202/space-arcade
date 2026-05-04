interface TutorialProps {
  /** 시드 기반으로 결정된 페이즈별 TARGET 시퀀스 — 동적 표시. */
  targetSequence: number[]
}

export function Tutorial({ targetSequence }: TutorialProps) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16,
      background: 'rgba(8,4,4,0.92)',
      padding: '22px 30px',
      maxWidth: 540,
      border: '1px solid rgba(212,160,106,0.35)',
      borderRadius: 8,
      boxShadow: '0 0 32px rgba(0,0,0,0.7)',
    }}>
      <div style={{
        fontFamily: "'Cinzel', Georgia, serif",
        fontSize: 22, fontWeight: 800,
        letterSpacing: 4,
        color: '#d4a06a',
        textShadow: '0 2px 4px rgba(0,0,0,0.8)',
        textAlign: 'center',
      }}>
        ◆ ARS APOTHECARII ◆
      </div>

      <div style={{
        textAlign: 'center', lineHeight: 1.6,
        fontSize: 14, color: '#f5e6c8',
        fontFamily: 'Georgia, serif',
      }}>
        드래그로 사각형 영역을 골라 약병의 합이<br/>
        <b style={{ color: '#ffd060' }}>TARGET dram</b>이 되면 처방이 완성됩니다.
      </div>

      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '8px 14px',
        background: 'rgba(40,22,14,0.6)',
        border: '1px solid rgba(212,160,106,0.25)',
        borderRadius: 6,
      }}>
        <span style={{
          fontSize: 11, letterSpacing: 3, color: '#d4a06a',
          fontFamily: "'Cinzel', Georgia, serif",
        }}>
          TARGET 시퀀스
        </span>
        {targetSequence.map((t, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{
              fontFamily: "'Cinzel', Georgia, serif",
              fontSize: 18, fontWeight: 900, color: '#ffd060',
              minWidth: 22, textAlign: 'center',
              textShadow: '0 0 10px rgba(255,208,96,0.5)',
            }}>{t}</div>
            {i < targetSequence.length - 1 && (
              <span style={{ color: 'rgba(212,160,106,0.45)' }}>→</span>
            )}
          </div>
        ))}
      </div>

      <div style={{
        fontFamily: 'Georgia, serif',
        fontSize: 12, color: 'rgba(245,230,200,0.6)',
        letterSpacing: 1,
      }}>
        20초마다 TARGET 변경 · 60초 안에 최대한 많은 처방 조제
      </div>
    </div>
  )
}

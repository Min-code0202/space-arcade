import { FONT_DISPLAY, FONT_NUMERIC, COLOR, PANEL_BORDER } from '../tokens'

/**
 * RA_FALL 튜토리얼 — 콤팩트 (16:9 박스 작은 모니터에서도 안 잘림).
 * 1) 라틴어/이집트 부제 작게
 * 2) 핵심 미션 큼직
 * 3) HOW 3-step (드래그 → 발사 → 명중)
 * 4) 양궁 ring 점수 안내
 * 5) 푸터
 */
export function Tutorial() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10,
      background: 'rgba(20,12,4,0.96)',
      padding: '18px 22px',
      width: 460, maxWidth: '88%',
      maxHeight: '90%',
      border: `2px solid ${COLOR.gold}`,
      borderRadius: 10,
      boxShadow: '0 0 32px rgba(0,0,0,0.85), inset 0 0 18px rgba(212,170,90,0.08)',
    }}>
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: 10, fontWeight: 700,
        letterSpacing: 5, color: 'rgba(212,170,90,0.7)', textAlign: 'center',
      }}>
        ◆ ARCUS RA ◆
      </div>

      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: 18, fontWeight: 900,
        color: COLOR.papyrusHi, textAlign: 'center',
        textShadow: '0 2px 4px rgba(0,0,0,0.9)',
        lineHeight: 1.3,
      }}>
        활을 당겨 <span style={{ color: COLOR.goldHi, fontFamily: FONT_NUMERIC }}>태양</span>을 떨궈라
      </div>

      {/* HOW 3 step */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, width: '100%',
      }}>
        {[
          { num: '1', label: '드래그', desc: '활 위에서 뒤로' },
          { num: '2', label: '조준', desc: '거리=파워 / 방향=각도' },
          { num: '3', label: '발사', desc: '놓으면 화살 발사' },
        ].map((s) => (
          <div key={s.num} style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
            padding: '6px 4px',
            background: 'rgba(60,30,12,0.55)',
            border: `1px solid ${PANEL_BORDER}`,
            borderRadius: 5,
          }}>
            <div style={{ fontFamily: FONT_NUMERIC, fontSize: 16, fontWeight: 700, color: COLOR.goldHi, lineHeight: 1 }}>
              {s.num}
            </div>
            <div style={{ fontFamily: FONT_DISPLAY, fontSize: 11, fontWeight: 700, color: COLOR.papyrusHi, letterSpacing: 1 }}>
              {s.label}
            </div>
            <div style={{ fontFamily: FONT_DISPLAY, fontSize: 9, color: 'rgba(245,223,166,0.65)', textAlign: 'center' }}>
              {s.desc}
            </div>
          </div>
        ))}
      </div>

      {/* ring 점수 안내 */}
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
        width: '100%',
        padding: '8px 10px',
        background: 'linear-gradient(180deg, rgba(60,30,12,0.5), rgba(20,10,4,0.5))',
        border: `1px solid ${PANEL_BORDER}`,
        borderRadius: 5,
      }}>
        <span style={{ fontFamily: FONT_DISPLAY, fontSize: 9, letterSpacing: 3, color: COLOR.gold }}>
          정중앙 = 10점 · 외곽 = 1점 · 콤보 보너스
        </span>
      </div>

      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: 10, color: 'rgba(245,223,166,0.6)',
        letterSpacing: 1, textAlign: 'center',
      }}>
        60초 안에 최대한 많은 점수
      </div>
    </div>
  )
}

import { FONT_DISPLAY, FONT_NUMERIC, COLOR, PANEL_BORDER } from '../tokens'
import { TutorialDemo } from './TutorialDemo'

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
      animation: 'raTutorialIn 320ms cubic-bezier(0.2, 0.8, 0.3, 1.15) both',
      transformOrigin: 'center',
    }}>
      <style>{`
        @keyframes raTutorialIn {
          0%   { opacity: 0; transform: translateY(-8px) scale(0.96); }
          100% { opacity: 1; transform: translateY(0)    scale(1); }
        }
      `}</style>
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
        화살로 <span style={{ color: COLOR.goldHi, fontFamily: FONT_NUMERIC }}>태양</span>을 떨궈라
      </div>

      {/* 실제 게임 메커니즘 4초 루프 데모 — DASH/PLAGUE 패턴 */}
      <TutorialDemo />

      {/* HOW 3 step */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, width: '100%',
      }}>
        {[
          { num: '1', label: '드래그', desc: '화면 어디서든 뒤로 당김' },
          { num: '2', label: '조준', desc: '거리=파워 / 반대 방향으로 발사' },
          { num: '3', label: '명중', desc: '깜박일 때 사라지기 전에 쏴' },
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
          BULL = 10점 · 외곽 = 3점 · 콤보 ×2 보너스 (miss = ×1)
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

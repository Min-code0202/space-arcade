import { FONT_DISPLAY, FONT_NUMERIC, COLOR, PANEL_BORDER } from '../tokens'
import { TutorialDemo } from './TutorialDemo'

interface TutorialProps {
  targetSequence: number[]
}

/**
 * 가독성 우선 — 큰 라벨 + 단계별 시각 분리.
 * 1) 게임 이름 (작게, 라틴어 부제)
 * 2) 핵심 미션 한 줄 (큼직하게)
 * 3) 실제 게임 미니 데모 (4초 루프)
 * 4) HOW 설명 (드래그 → 합 → 처방)
 * 5) TARGET 시퀀스 (3페이즈 카드)
 * 6) 시간/조건 푸터
 *
 * 사이즈: 16:9 게임 박스(작은 모니터=720p 기준 height ~720px)에서도 안 잘리도록
 * width 460, padding 18px 12px, gap 10px로 콤팩트하게 압축.
 */
export function Tutorial({ targetSequence }: TutorialProps) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10,
      background: 'rgba(8,4,4,0.96)',
      padding: '18px 22px',
      width: 460, maxWidth: '88%',
      maxHeight: '90%',
      border: `2px solid ${COLOR.amber}`,
      borderRadius: 10,
      boxShadow: '0 0 32px rgba(0,0,0,0.85), inset 0 0 18px rgba(212,160,106,0.08)',
    }}>
      {/* 라틴어 부제 */}
      <div style={{
        fontFamily: FONT_DISPLAY,
        fontSize: 10, fontWeight: 700,
        letterSpacing: 5,
        color: 'rgba(212,160,106,0.7)',
        textAlign: 'center',
      }}>
        ◆ ARS APOTHECARII ◆
      </div>

      {/* 핵심 미션 */}
      <div style={{
        fontFamily: FONT_DISPLAY,
        fontSize: 18, fontWeight: 900,
        color: COLOR.cream,
        textAlign: 'center',
        textShadow: '0 2px 4px rgba(0,0,0,0.9)',
        lineHeight: 1.3,
      }}>
        약병 숫자의 합이 <span style={{ color: COLOR.amberHi, fontFamily: FONT_NUMERIC }}>SUMMA</span>가 되도록 드래그로 묶어 제거
      </div>

      {/* 실제 게임 미니 데모 */}
      <TutorialDemo />

      {/* HOW 설명 — 3 step */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: 6, width: '100%',
      }}>
        {[
          { num: '1', label: '드래그', desc: '여러 약병 묶기' },
          { num: '2', label: '숫자 합 = SUMMA', desc: '예: 5+4+1+2=12' },
          { num: '3', label: '제거 +1점', desc: '많이 처방할수록 점수↑' },
        ].map((s) => (
          <div key={s.num} style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
            padding: '6px 4px',
            background: 'rgba(40,22,14,0.55)',
            border: `1px solid ${PANEL_BORDER}`,
            borderRadius: 5,
          }}>
            <div style={{
              fontFamily: FONT_NUMERIC, fontSize: 16, fontWeight: 700,
              color: COLOR.amberHi, lineHeight: 1,
            }}>{s.num}</div>
            <div style={{
              fontFamily: FONT_DISPLAY, fontSize: 11, fontWeight: 700,
              color: COLOR.cream, letterSpacing: 1,
            }}>{s.label}</div>
            <div style={{
              fontFamily: FONT_DISPLAY, fontSize: 9,
              color: 'rgba(245,230,200,0.65)', textAlign: 'center',
            }}>{s.desc}</div>
          </div>
        ))}
      </div>

      {/* TARGET 시퀀스 */}
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
        width: '100%',
        padding: '8px 10px',
        background: 'linear-gradient(180deg, rgba(60,30,20,0.5), rgba(20,10,8,0.5))',
        border: `1px solid ${PANEL_BORDER}`,
        borderRadius: 5,
      }}>
        <span style={{
          fontFamily: FONT_DISPLAY,
          fontSize: 9, letterSpacing: 3, color: COLOR.amber,
        }}>
          TARGET 시퀀스 (20s × 3 페이즈)
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {targetSequence.map((t, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center',
              }}>
                <div style={{
                  fontFamily: FONT_NUMERIC,
                  fontSize: 22, fontWeight: 700, color: COLOR.amberHi,
                  minWidth: 28, textAlign: 'center',
                  textShadow: '0 0 12px rgba(255,208,96,0.6)',
                  lineHeight: 1,
                }}>{t}</div>
                <div style={{
                  fontFamily: FONT_DISPLAY,
                  fontSize: 8, color: 'rgba(245,230,200,0.5)',
                  letterSpacing: 1,
                }}>
                  PHASE {i + 1}
                </div>
              </div>
              {i < targetSequence.length - 1 && (
                <span style={{
                  fontFamily: FONT_NUMERIC,
                  fontSize: 14, color: 'rgba(212,160,106,0.55)',
                }}>→</span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 푸터 */}
      <div style={{
        fontFamily: FONT_DISPLAY,
        fontSize: 10, color: 'rgba(245,230,200,0.6)',
        letterSpacing: 1,
        textAlign: 'center',
      }}>
        60초 안에 최대한 많은 처방 조제
      </div>
    </div>
  )
}

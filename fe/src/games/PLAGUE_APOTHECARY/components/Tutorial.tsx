import { FONT_DISPLAY, FONT_NUMERIC, COLOR, PANEL_BORDER } from '../tokens'
import { TutorialDemo } from './TutorialDemo'

interface TutorialProps {
  targetSequence: number[]
}

/**
 * 가독성 우선 — 큰 라벨 + 단계별 시각 분리.
 * 1) 게임 이름 (작게, 라틴어 부제)
 * 2) 핵심 미션 한 줄 (큼직하게)
 * 3) HOW 설명 (드래그 → 합 → 처방)
 * 4) TARGET 시퀀스 (3페이즈 카드)
 * 5) 시간/조건 푸터
 */
export function Tutorial({ targetSequence }: TutorialProps) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18,
      // 더 진한 배경 + 강한 그림자 → 게임 그리드 위에서 또렷이 분리
      background: 'rgba(8,4,4,0.96)',
      padding: '28px 36px',
      width: 600, maxWidth: '92%',
      border: `2px solid ${COLOR.amber}`,
      borderRadius: 10,
      boxShadow: '0 0 40px rgba(0,0,0,0.85), inset 0 0 24px rgba(212,160,106,0.08)',
    }}>
      {/* 라틴어 부제 — 작게 */}
      <div style={{
        fontFamily: FONT_DISPLAY,
        fontSize: 11, fontWeight: 700,
        letterSpacing: 6,
        color: 'rgba(212,160,106,0.7)',
        textAlign: 'center',
      }}>
        ◆ ARS APOTHECARII ◆
      </div>

      {/* 핵심 미션 — 큼직 */}
      <div style={{
        fontFamily: FONT_DISPLAY,
        fontSize: 24, fontWeight: 900,
        color: COLOR.cream,
        textAlign: 'center',
        textShadow: '0 2px 4px rgba(0,0,0,0.9)',
        lineHeight: 1.3,
      }}>
        합이 <span style={{ color: COLOR.amberHi, fontFamily: FONT_NUMERIC }}>TARGET</span>이 되도록<br/>
        약병을 묶어 처방하라
      </div>

      {/* 실제 게임 미니 데모 (4초 루프) */}
      <TutorialDemo />

      {/* HOW 설명 — 3 step */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: 8, width: '100%',
      }}>
        {[
          { num: '1', label: '드래그', desc: '사각형 영역 선택' },
          { num: '2', label: '합 = TARGET', desc: '약병들의 dram 합' },
          { num: '3', label: '제거', desc: '처방 완성 +1' },
        ].map((s) => (
          <div key={s.num} style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
            padding: '10px 8px',
            background: 'rgba(40,22,14,0.55)',
            border: `1px solid ${PANEL_BORDER}`,
            borderRadius: 6,
          }}>
            <div style={{
              fontFamily: FONT_NUMERIC, fontSize: 22, fontWeight: 700,
              color: COLOR.amberHi, lineHeight: 1,
            }}>{s.num}</div>
            <div style={{
              fontFamily: FONT_DISPLAY, fontSize: 13, fontWeight: 700,
              color: COLOR.cream, letterSpacing: 1,
            }}>{s.label}</div>
            <div style={{
              fontFamily: FONT_DISPLAY, fontSize: 11,
              color: 'rgba(245,230,200,0.65)', textAlign: 'center',
            }}>{s.desc}</div>
          </div>
        ))}
      </div>

      {/* TARGET 시퀀스 — 3 페이즈 */}
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
        width: '100%',
        padding: '12px 14px',
        background: 'linear-gradient(180deg, rgba(60,30,20,0.5), rgba(20,10,8,0.5))',
        border: `1px solid ${PANEL_BORDER}`,
        borderRadius: 6,
      }}>
        <span style={{
          fontFamily: FONT_DISPLAY,
          fontSize: 11, letterSpacing: 4, color: COLOR.amber,
        }}>
          TARGET 시퀀스 (20s × 3 페이즈)
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          {targetSequence.map((t, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center',
              }}>
                <div style={{
                  fontFamily: FONT_NUMERIC,
                  fontSize: 30, fontWeight: 700, color: COLOR.amberHi,
                  minWidth: 36, textAlign: 'center',
                  textShadow: '0 0 14px rgba(255,208,96,0.6)',
                  lineHeight: 1,
                }}>{t}</div>
                <div style={{
                  fontFamily: FONT_DISPLAY,
                  fontSize: 9, color: 'rgba(245,230,200,0.5)',
                  letterSpacing: 1,
                }}>
                  PHASE {i + 1}
                </div>
              </div>
              {i < targetSequence.length - 1 && (
                <span style={{
                  fontFamily: FONT_NUMERIC,
                  fontSize: 18, color: 'rgba(212,160,106,0.55)',
                }}>→</span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 푸터 */}
      <div style={{
        fontFamily: FONT_DISPLAY,
        fontSize: 12, color: 'rgba(245,230,200,0.65)',
        letterSpacing: 1,
        textAlign: 'center',
      }}>
        60초 안에 최대한 많은 처방 조제
      </div>
    </div>
  )
}

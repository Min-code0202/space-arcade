import { FONT_DISPLAY, FONT_NUMERIC, COLOR } from '../tokens'
import { TutorialDemo } from './TutorialDemo'
import { RA_FALL_ASSETS } from '../assets'
import { TARGET_SPECS } from '../game/constants'

/**
 * RA_FALL 튜토리얼 — 부제 → 핵심 미션 → 데모(시각) → 표적별 점수표(에셋 + 점수).
 * 점수표는 가독성 핵심 — 각 표적이 어떻게 생겼는지 + 몇 점인지 한눈에.
 */
export function Tutorial() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12,
      background: 'rgba(20,12,4,0.96)',
      padding: '20px 24px',
      width: 480, maxWidth: '90%',
      maxHeight: '92%',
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

      {/* 부제 */}
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: 10, fontWeight: 700,
        letterSpacing: 5, color: 'rgba(212,170,90,0.7)', textAlign: 'center',
      }}>
        ◆ ARCUS RA ◆
      </div>

      {/* 핵심 미션 */}
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: 20, fontWeight: 900,
        color: COLOR.papyrusHi, textAlign: 'center',
        textShadow: '0 2px 4px rgba(0,0,0,0.9)',
        lineHeight: 1.3,
      }}>
        화살로 <span style={{ color: COLOR.goldHi, fontFamily: FONT_NUMERIC }}>표적</span>을 떨궈라
      </div>

      {/* 데모 — 6초 루프 */}
      <TutorialDemo />

      {/* 표적별 점수표 — 에셋 이미지 + 큰 점수 텍스트로 직관적 */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, width: '100%',
      }}>
        <ScoreCard
          imgUrl={RA_FALL_ASSETS.targetSun}
          label="라"
          en="SUN"
          score={TARGET_SPECS.sun.score}
          comboGain={TARGET_SPECS.sun.comboGain}
          color={COLOR.goldHi}
        />
        <ScoreCard
          imgUrl={RA_FALL_ASSETS.targetMoon}
          label="달"
          en="MOON"
          score={TARGET_SPECS.moon.score}
          comboGain={TARGET_SPECS.moon.comboGain}
          color="#e0e8f0"
        />
        <ScoreCard
          imgUrl={RA_FALL_ASSETS.targetStar}
          label="별"
          en="STAR"
          score={TARGET_SPECS.star.score}
          comboGain={TARGET_SPECS.star.comboGain}
          color="#7090d0"
        />
      </div>

      {/* 페이즈 안내 — 60초 라운드의 4개 단계 */}
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: 10, letterSpacing: 2,
        color: COLOR.gold, opacity: 0.9, textAlign: 'center',
        whiteSpace: 'nowrap',
      }}>
        <span style={{ color: '#ffd86b' }}>SUN</span>
        <span style={{ opacity: 0.5, margin: '0 4px' }}>·</span>
        <span style={{ color: '#e0e8f0' }}>MOON</span>
        <span style={{ opacity: 0.5, margin: '0 4px' }}>·</span>
        <span style={{ color: '#7090d0' }}>STAR</span>
        <span style={{ opacity: 0.5, margin: '0 4px' }}>·</span>
        <span style={{ color: '#ff6e4a', fontWeight: 700 }}>★ FEVER ★</span>
      </div>
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: 9, letterSpacing: 1.5,
        color: COLOR.gold, opacity: 0.65, textAlign: 'center',
        whiteSpace: 'nowrap',
      }}>
        15초마다 페이즈 전환 · 콤보 ×2 보너스 · 미스 ×1
      </div>
    </div>
  )
}

function ScoreCard({ imgUrl, label, en, score, comboGain, color }: {
  imgUrl: string; label: string; en: string;
  score: number; comboGain: number; color: string;
}) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
      padding: '10px 6px',
      background: 'linear-gradient(180deg, rgba(60,30,12,0.6), rgba(20,10,4,0.7))',
      border: '1px solid rgba(212,170,90,0.3)',
      borderRadius: 6,
    }}>
      {/* 표적 에셋 — 큰 사이즈로 가시성 ↑ */}
      <img
        src={imgUrl}
        alt={en}
        width={48} height={48}
        style={{
          objectFit: 'contain',
          filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.6))',
        }}
        draggable={false}
      />
      {/* 라벨 */}
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: 10, fontWeight: 700,
        letterSpacing: 2, color: 'rgba(245,223,166,0.85)',
      }}>
        {label} <span style={{ opacity: 0.5, fontSize: 8 }}>{en}</span>
      </div>
      {/* 큰 점수 */}
      <div style={{
        fontFamily: FONT_NUMERIC, fontSize: 22, fontWeight: 900,
        color, lineHeight: 1,
        textShadow: `0 0 12px ${color}55, 0 2px 4px rgba(0,0,0,0.8)`,
      }}>
        +{score}
      </div>
      {/* combo gain */}
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: 9,
        color: COLOR.gold, opacity: 0.75, letterSpacing: 1,
      }}>
        콤보 +{comboGain}
      </div>
    </div>
  )
}

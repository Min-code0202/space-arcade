import { useState, useEffect, useRef } from 'react';
import { PHASE as P } from '../game/constants.js';

const FONT_DISPLAY = "'Cinzel', 'Malgun Gothic', '맑은 고딕', sans-serif";
const FONT_NUMERIC = "'DotGothic16', 'Malgun Gothic', '맑은 고딕', monospace";
const SHADOW_TEXT    = '1px 1px 0 rgba(0,0,0,0.9), 2px 2px 0 rgba(0,0,0,0.55)';
const SHADOW_OUTLINE = '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 2px 2px 2px rgba(0,0,0,0.6)';

const pixelBorder = (color, size = 2) => ({
  boxShadow: [
    `-${size}px 0 0 0 ${color}`,
    `${size}px 0 0 0 ${color}`,
    `0 -${size}px 0 0 ${color}`,
    `0 ${size}px 0 0 ${color}`,
  ].join(', '),
});

async function submitResult(payload) {
  console.log('[ResultOverlay] submit payload', payload);
  await new Promise(r => setTimeout(r, 500));
  return { ok: true, rank: null };
}

const STATUS_LABEL = {
  idle:    '',
  sending: '리더보드 전송 중…',
  ok:      '전송 완료',
  error:   '전송 실패',
};

// 순차 등장 stagger — 미니게임 결과창 flow
const STAGGER_MS = 140;

export function ResultOverlay({ payload, onRestart, onExit }) {
  const [status, setStatus] = useState('idle');
  const [stage, setStage] = useState(0);
  const submittedRef = useRef(false);

  useEffect(() => {
    if (!payload) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStage(1);
    let i = 1;
    const id = setInterval(() => {
      i += 1;
      setStage(i);
      if (i >= 8) clearInterval(id);
    }, STAGGER_MS);
    return () => clearInterval(id);
  }, [payload]);

  useEffect(() => {
    if (!payload || submittedRef.current) return;
    submittedRef.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStatus('sending');
    submitResult(payload)
      .then(() => setStatus('ok'))
      .catch(() => setStatus('error'));
  }, [payload]);

  // R / Enter / Space 즉시 재시작 — 미니게임 compilation flow
  useEffect(() => {
    if (!payload) return;
    const onKey = (e) => {
      if (e.code === 'KeyR' || e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onRestart?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [payload, onRestart]);

  if (!payload) return null;

  const cleared   = payload.reason === 'cleared';
  const heroColor = cleared ? '#ffe080' : (P.EXTREME.key);
  const heroLabel = cleared ? '완주' : '시간 초과';
  const subtitle  = cleared ? '✦ GOAL 도달 ✦' : '✦ 미완주 ✦';
  const specialties = payload.specialties ?? null;

  return (
    <div style={{
      position: 'absolute', inset: 0,
      background: 'rgba(8,4,2,0.82)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 60, animation: 'hudFadeIn 0.3s linear forwards',
    }}>
      <div style={{
        background: 'rgba(12,8,4,0.96)',
        padding: 'clamp(16px, 4%, 32px) clamp(20px, 6%, 52px)',
        width: 'min(92%, 600px)',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14,
        ...pixelBorder(heroColor, 3),
      }}>
        <Fade show={stage >= 1}>
          <div style={{
            fontFamily: FONT_DISPLAY, fontSize: 11, letterSpacing: 5,
            color: '#a08040', textShadow: SHADOW_TEXT,
          }}>
            {subtitle}
          </div>
        </Fade>

        <Fade show={stage >= 2}>
          <div style={{
            fontFamily: FONT_DISPLAY, fontSize: 48, fontWeight: 900,
            letterSpacing: 4, color: heroColor,
            textShadow: SHADOW_OUTLINE,
          }}>
            {heroLabel}
          </div>
        </Fade>

        <Fade show={stage >= 3}>
          <div style={{
            fontFamily: FONT_DISPLAY, fontSize: 36, fontWeight: 900,
            letterSpacing: 2, color: '#c8a060',
            textShadow: SHADOW_OUTLINE,
          }}>
            {payload.coinScore.toLocaleString()}
            <span style={{ fontSize: 16, opacity: 0.55, marginLeft: 6 }}>점</span>
          </div>
        </Fade>

        <Fade show={stage >= 4}>
          <div style={{
            width: '100%',
            borderTop: '1px solid rgba(120,90,50,0.5)',
            paddingTop: 12,
            display: 'grid', gridTemplateColumns: '1fr 1fr',
            gap: '10px 32px',
          }}>
            <Stat label="최대 콤보" value={`×${payload.maxCombo}`} color="#ffb830" />
            <Stat label="미스" value={payload.missCount}
                  color={payload.missCount === 0 ? '#8ab8d4' : '#aa2010'} />
            <Stat label="시드" value={payload.seed} color="#8a7040" mono />
          </div>
        </Fade>

        {specialties && (
          <Fade show={stage >= 5}>
            <div style={{
              width: '100%',
              paddingTop: 8,
              borderTop: '1px solid rgba(120,90,50,0.3)',
              display: 'flex', flexDirection: 'column', gap: 4,
            }}>
              <div style={{
                fontFamily: FONT_DISPLAY, fontSize: 10,
                letterSpacing: 3, color: '#7a5d2c',
                textAlign: 'center',
              }}>
                ✦ 이번 런 주력 ✦
              </div>
              <SpecialtyRow label="Arcane"   name={specialties.NORMAL}  color="#c8a050" />
              <SpecialtyRow label="Astral"   name={specialties.FLIGHT}  color="#8ab8d4" />
              <SpecialtyRow label="Reversal" name={specialties.FLIP}    color="#a060e0" />
              <SpecialtyRow label="Inferno"  name={specialties.EXTREME} color="#aa2010" />
            </div>
          </Fade>
        )}

        <Fade show={stage >= 5}>
          <div style={{
            fontFamily: FONT_NUMERIC, fontSize: 11, letterSpacing: 1.5,
            color: status === 'ok'    ? '#8ab8d4'
                 : status === 'error' ? P.EXTREME.key
                 : '#a08040',
            minHeight: 14, textShadow: SHADOW_TEXT,
          }}>
            {STATUS_LABEL[status]}
          </div>
        </Fade>

        <Fade show={stage >= 5}>
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            gap: 6,
          }}>
            <div style={{ display: 'flex', gap: 12 }}>
              <Button color={P.NORMAL.key} onClick={onRestart}>재도전</Button>
              {onExit && <Button color="#8a7040" onClick={onExit}>나가기</Button>}
            </div>
            <div style={{
              fontFamily: FONT_NUMERIC, fontSize: 10,
              color: '#6a5030', letterSpacing: 1,
              textShadow: SHADOW_TEXT,
            }}>
              R / Enter / Space — 즉시 재시작
            </div>
          </div>
        </Fade>
      </div>
    </div>
  );
}

const SPECIALTY_LABELS = {
  spike_1: '스파이크', spike_2: '연속 스파이크',
  stair_set: '계단', block: '블록', block_spike: '블록+스파이크',
  swinging_axe: '진자 도끼', moving_platform: '이동 발판',
  pipe_wide: '넓은 파이프', pipe: '파이프',
  pipe_narrow: '좁은 파이프', pipe_very_narrow: '극협 파이프',
  astral_orb: '아스트랄 오브',
  spike_ceil_1: '천장 스파이크', spike_ceil_2: '천장 2연',
  spike_ceil_3: '천장 3연', spike_ceil_combo: '천장 콤보',
  block_ceil: '천장 블록', block_spike_ceil: '천장 블록+스파이크',
  stair_set_flip: '뒤집힌 계단', fireball_ceil: '천장 파이어볼',
  fireball_spike_ceil: '천장 불+가시',
  fireball_wall: '파이어볼 벽', fireball_rhythm: '파이어볼 리듬',
  triple_spike: '3연 스파이크', lava_fireball: '용암+불',
  spike_block_spike: '스파이크-블록-스파이크', lava_pit: '용암 구덩이',
};

function SpecialtyRow({ label, name, color }) {
  const ko = SPECIALTY_LABELS[name] ?? name;
  return (
    <div style={{
      display: 'grid', gridTemplateColumns: '80px 1fr',
      columnGap: 10,
      fontFamily: FONT_NUMERIC, fontSize: 11, letterSpacing: 0.5,
      textShadow: SHADOW_TEXT,
    }}>
      <span style={{ color, fontWeight: 700 }}>{label}</span>
      <span style={{ color: '#e0c890' }}>{ko}</span>
    </div>
  );
}

function Fade({ show, children }) {
  return (
    <div style={{
      opacity: show ? 1 : 0,
      transform: show ? 'translateY(0)' : 'translateY(6px)',
      transition: 'opacity 0.25s ease-out, transform 0.25s ease-out',
    }}>
      {children}
    </div>
  );
}

function Stat({ label, value, color, mono }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 130 }}>
      <span style={{
        fontFamily: FONT_DISPLAY, fontSize: 10, letterSpacing: 1.5,
        color: '#7a5d2c',
      }}>
        {label}
      </span>
      <span style={{
        fontFamily: mono ? FONT_NUMERIC : FONT_DISPLAY,
        fontSize: mono ? 16 : 22, fontWeight: 700,
        color, textShadow: SHADOW_TEXT,
      }}>
        {value}
      </span>
    </div>
  );
}

function Button({ color, onClick, children }) {
  return (
    <button
      onClick={onClick}
      style={{
        background: 'rgba(20,12,4,0.95)', color,
        padding: '10px 22px',
        fontFamily: FONT_DISPLAY, fontSize: 14, fontWeight: 700,
        letterSpacing: 2,
        border: 'none', cursor: 'pointer', textShadow: SHADOW_TEXT,
        ...pixelBorder(color, 2),
      }}
    >
      {children}
    </button>
  );
}

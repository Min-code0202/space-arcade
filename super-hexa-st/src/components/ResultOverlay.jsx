import { useState, useEffect, useRef } from 'react';
import { PHASE as P } from '../game/constants.js';

const FONT_DISPLAY = "'Cinzel', 'Malgun Gothic', '맑은 고딕', sans-serif";
const FONT_NUMERIC = "'DotGothic16', 'Malgun Gothic', '맑은 고딕', monospace";
const SHADOW_TEXT    = '1px 1px 0 rgba(0,0,0,0.9), 2px 2px 0 rgba(0,0,0,0.55)';
const SHADOW_OUTLINE = '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 2px 2px 2px rgba(0,0,0,0.6)';

const PHASE_LABEL = {
  JAZZ:      '재즈 바',
  CLASSICAL: '클래식 홀',
  HIPHOP:    '블록 파티',
  ROCK:      '록 아레나',
  EDM:       'EDM 드롭',
};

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

// 피드백 v5 #7: 점수 breakdown 항목을 순차 등장시켜 "집계 → 결과" 플로우 만들기
const BREAKDOWN_STAGGER_MS = 140;

export function ResultOverlay({ payload, onRestart, onExit }) {
  const [status, setStatus] = useState('idle');
  const submittedRef = useRef(false);

  // 진입 애니메이션 — 첫 요소는 즉시 보이고 이후 순차 등장
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (!payload) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStage(1);                            // 즉시 첫 요소 등장 — 140ms 공백 없음
    let i = 1;
    const id = setInterval(() => {
      i += 1;
      setStage(i);
      if (i >= 10) clearInterval(id);
    }, BREAKDOWN_STAGGER_MS);
    return () => clearInterval(id);
  }, [payload]);

  useEffect(() => {
    if (!payload || submittedRef.current) return;
    submittedRef.current = true;
    setStatus('sending');
    submitResult(payload)
      .then(() => setStatus('ok'))
      .catch(() => setStatus('error'));
  }, [payload]);

  // R/Enter 키로 즉시 재시작 — 미니게임 compilation flow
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

  // 스코어 어택 미니게임 — 60초 고정, 탈락 경로 없음 → 항상 "셋 종료"
  const heroColor   = '#a0d8f0';
  const phaseClears = payload.phaseClears ?? [];
  const perfectAll  = payload.missCount === 0;

  return (
    <div style={{
      position: 'absolute', inset: 0,
      background: 'rgba(2,4,8,0.82)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 60,                           // HUD/PauseOverlay(50) 보다 높게
      animation: 'hudFadeIn 0.3s linear forwards',
    }}>
      <div style={{
        background: 'rgba(5,8,14,0.96)',
        padding: 'clamp(16px, 4%, 32px) clamp(20px, 6%, 52px)',
        width: 'min(92%, 620px)',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14,
        ...pixelBorder(heroColor, 3),
      }}>
        <Fade show={stage >= 1}>
          <div style={{
            fontFamily: FONT_DISPLAY, fontSize: 11, letterSpacing: 6,
            color: '#6a8a9a', textShadow: SHADOW_TEXT,
          }}>
            ✦ 기록 ✦
          </div>
        </Fade>

        <Fade show={stage >= 2}>
          <div style={{
            fontFamily: FONT_DISPLAY, fontSize: 42, fontWeight: 900,
            letterSpacing: 4, color: heroColor,
            textShadow: SHADOW_OUTLINE,
          }}>
            {payload.coinScore.toLocaleString()}
            <span style={{ fontSize: 18, opacity: 0.55, marginLeft: 6 }}>점</span>
          </div>
        </Fade>

        {perfectAll && (
          <Fade show={stage >= 3}>
            <div style={{
              fontFamily: FONT_DISPLAY, fontSize: 13, letterSpacing: 4,
              fontWeight: 900, color: '#ffe080',
              background: 'rgba(50,40,12,0.55)',
              padding: '4px 14px',
              textShadow: SHADOW_OUTLINE,
              ...pixelBorder('#ffe080', 2),
            }}>
              ✦ PERFECT — 노 히트 ✦
            </div>
          </Fade>
        )}

        {/* 페이즈별 클리어 breakdown — 순차 등장 */}
        {phaseClears.length > 0 && (
          <div style={{
            display: 'flex', flexDirection: 'column',
            gap: 4, width: '100%', marginTop: 4,
          }}>
            {phaseClears.map((pc, i) => (
              <Fade key={pc.phase} show={stage >= 3 + i}>
                <BreakdownRow
                  label={`${PHASE_LABEL[pc.phase] ?? pc.phase} 퍼펙트`}
                  value={`+${pc.bonus.toLocaleString()}`}
                  color={(P[pc.phase] ?? P.JAZZ).key}
                />
              </Fade>
            ))}
          </div>
        )}

        <Fade show={stage >= 3 + phaseClears.length}>
          <div style={{
            width: '100%',
            borderTop: '1px solid rgba(72,96,120,0.5)',
            paddingTop: 12, marginTop: 4,
            display: 'grid', gridTemplateColumns: '1fr 1fr',
            gap: '10px 32px',
          }}>
            <Stat label="최대 콤보" value={`×${payload.maxCombo}`} color="#a0d8f0" />
            <Stat label="근접 통과" value={payload.closeCallCount ?? 0}
                  color={(payload.closeCallCount ?? 0) > 0 ? '#ffe080' : '#506878'} />
            <Stat label="미스"      value={payload.missCount}
                  color={payload.missCount === 0 ? '#80f0a0' : '#ff4060'} />
            <Stat label="시드"      value={payload.seed} color="#5a7080" mono />
          </div>
        </Fade>

        <Fade show={stage >= 4 + phaseClears.length}>
          <div style={{
            fontFamily: FONT_NUMERIC, fontSize: 11, letterSpacing: 1.5,
            color: status === 'ok'    ? '#80f0a0'
                 : status === 'error' ? '#ff4060'
                 : '#6a8a9a',
            minHeight: 14, textShadow: SHADOW_TEXT,
          }}>
            {STATUS_LABEL[status]}
          </div>
        </Fade>

        <Fade show={stage >= 4 + phaseClears.length}>
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            gap: 8,
          }}>
            <div style={{ display: 'flex', gap: 12 }}>
              <Button color="#a0d8f0" onClick={onRestart}>재도전</Button>
              {onExit && <Button color="#506878" onClick={onExit}>나가기</Button>}
            </div>
            <div style={{
              fontFamily: FONT_NUMERIC, fontSize: 10,
              color: '#5a7080', letterSpacing: 1,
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

function Fade({ show, children }) {
  return (
    <div style={{
      opacity: show ? 1 : 0,
      transform: show ? 'translateY(0)' : 'translateY(6px)',
      transition: 'opacity 0.28s ease-out, transform 0.28s ease-out',
    }}>
      {children}
    </div>
  );
}

function BreakdownRow({ label, value, color }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '3px 10px',
      fontFamily: FONT_NUMERIC, fontSize: 12, letterSpacing: 0.5,
      background: 'rgba(10,18,28,0.6)',
      color,
      textShadow: SHADOW_TEXT,
    }}>
      <span>✦ {label}</span>
      <span style={{ color: '#ffe080', fontWeight: 700 }}>{value}</span>
    </div>
  );
}

function Stat({ label, value, color, mono, big }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 130 }}>
      <span style={{
        fontFamily: FONT_DISPLAY, fontSize: 11, letterSpacing: 1,
        color: '#5a7080',
      }}>{label}</span>
      <span style={{
        fontFamily: mono ? FONT_NUMERIC : FONT_DISPLAY,
        fontSize: big ? 28 : (mono ? 16 : 22), fontWeight: 700,
        color, textShadow: SHADOW_TEXT,
      }}>{value}</span>
    </div>
  );
}

function Button({ color, onClick, children }) {
  return (
    <button
      onClick={onClick}
      style={{
        background: 'rgba(8,16,24,0.95)', color,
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

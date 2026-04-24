import {
  FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT, SHADOW_OUTLINE,
  phaseKey, pixelBorder, fsize,
} from './tokens.js';

// ── 카운트다운 숫자 + 비주얼 튜토리얼 ─────────────
// 재설계: px 고정 크기로 작은 화면에서도 안정, 대시 설명 명시
export function Countdown({ countdown, phase }) {
  if (!countdown?.active) return null;
  const color   = phaseKey(phase);
  const isGo    = countdown.label === '시작';
  const goColor = '#ffe080';

  return (
    <>
      {/* 카운트다운 dimmer — 플레이어/벽 배경을 어둡게 덮어 튜토리얼에 집중 */}
      <div style={{
        position: 'absolute', inset: 0,
        background: 'rgba(2,4,8,0.62)',
        backdropFilter: 'blur(2px)',
        zIndex: 22,
        pointerEvents: 'none',
        animation: 'hudFadeIn 0.25s linear forwards',
      }} />

      <div key={countdown.label} style={{
        position: 'absolute', top: '22%', left: '50%',
        transform: 'translate(-50%, -50%)',
        fontFamily: FONT_DISPLAY,
        fontSize: fsize(isGo ? 100 : 140),
        fontWeight: 900,
        letterSpacing: isGo ? 4 : 0,
        color: isGo ? goColor : color,
        background: 'rgba(5,8,14,0.62)',
        padding: '10px 40px',
        animation: 'countdownPulse 1s ease-out forwards',
        textShadow: SHADOW_OUTLINE,
        zIndex: 30,
        ...pixelBorder(isGo ? goColor : color, 3),
      }}>
        {countdown.label}
      </div>

      <div style={{
        position: 'absolute',
        top: '50%', left: '50%',
        transform: 'translate(-50%, 0)',
        display: 'flex', flexDirection: 'column', alignItems: 'stretch',
        gap: 14,
        background: 'rgba(5,8,14,0.92)',
        padding: '18px 26px',
        minWidth: 520, maxWidth: 620,
        zIndex: 25,
        ...pixelBorder('#486078', 2),
      }}>
        <HeroRow color={color} />

        <div style={{
          borderTop: '1px solid rgba(72,96,120,0.35)',
          paddingTop: 10,
          display: 'grid',
          gridTemplateColumns: '120px 1fr auto',     // 키 / 설명 / 힌트 — 항상 x축 정렬
          columnGap: 12, rowGap: 8,
          alignItems: 'center',
        }}>
          <KeyCell keys={['←', '→']} />
          <LabelCell color="#a0d8f0">커서 회전</LabelCell>
          <HintCell />

          <KeyCell keys={['Space']} />
          <LabelCell color="#ffe080">가장 가까운 틈으로 순간이동</LabelCell>
          <HintCell>쿨 2.8s</HintCell>

          <KeyCell keys={['Shift', '+', '←/→']} />
          <LabelCell color="#ff80d0">회전 가속</LabelCell>
          <HintCell />

          <KeyCell keys={['Esc']} />
          <LabelCell color="#8aa0b0">일시정지</LabelCell>
          <HintCell />
        </div>

        <PhaseTimeline current={phase} />
      </div>
    </>
  );
}

// ── 키 열 ────────────────────────────────────────
function KeyCell({ keys }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
      {keys.map((k, i) => k === '+' ? (
        <span key={i} style={{ color: '#7090a0', fontWeight: 700 }}>+</span>
      ) : (
        <Key key={i}>{k}</Key>
      ))}
    </div>
  );
}

function LabelCell({ color, children }) {
  return (
    <span style={{
      fontFamily: FONT_DISPLAY, fontSize: fsize(13),
      fontWeight: 700, letterSpacing: 0.8, color,
      textShadow: SHADOW_TEXT, whiteSpace: 'nowrap',
    }}>
      {children}
    </span>
  );
}

function HintCell({ children }) {
  return (
    <span style={{
      fontFamily: FONT_NUMERIC, fontSize: fsize(11),
      color: '#7090a0', letterSpacing: 0.5,
      textShadow: SHADOW_TEXT, whiteSpace: 'nowrap',
      minWidth: 48, textAlign: 'right',
    }}>
      {children ?? ''}
    </span>
  );
}

// ── 히어로 행: 미니 씬 + 핵심 게임플레이 설명 ──────
function HeroRow({ color }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 18,
      width: '100%',
    }}>
      <MiniScene color={color} />
      <div style={{
        fontFamily: FONT_NUMERIC, fontSize: fsize(13),
        color: '#d0e0ec', letterSpacing: 0.5, lineHeight: 1.5,
        textShadow: SHADOW_TEXT, flex: 1,
      }}>
        다가오는 벽의 <b style={{ color: '#ffe080' }}>빈 틈(gap)</b>에
        커서를 맞춰 통과하세요. 부딪히면 1초 무적 후 콤보 초기화.
        엣지 스쳐 통과하면 <b style={{ color: '#ffe080' }}>근접 보너스</b>.
      </div>
    </div>
  );
}

function Key({ children }) {
  return (
    <span style={{
      display: 'inline-block',
      minWidth: 22, padding: '3px 8px',
      background: 'rgba(30,48,64,0.92)',
      color: '#e8f0f8',
      fontFamily: FONT_NUMERIC, fontSize: fsize(12),
      fontWeight: 700, letterSpacing: 0.5,
      textAlign: 'center', textShadow: SHADOW_TEXT,
      ...pixelBorder('#8ab0c8', 1),
    }}>
      {children}
    </span>
  );
}

// ── 미니 씬: 원형 arena + gap + 커서 ────────────────
function MiniScene({ color }) {
  return (
    <div style={{
      flexShrink: 0,
      width: 120, height: 120,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        <defs>
          <filter id="mini-glow">
            <feGaussianBlur stdDeviation="1.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* 중심 헥사곤 코어 */}
        <polygon
          points="50,34 64,42 64,58 50,66 36,58 36,42"
          fill="#0a0e1a" stroke={color} strokeWidth="1.5"
        />
        {/* 외곽 벽 — top gap 50° */}
        <path
          d={arcPath(50, 50, 42, 48, -130, 230)}
          fill={color} opacity="0.85" filter="url(#mini-glow)"
        />
        {/* gap 표시 */}
        <line x1="50" y1="0" x2="50" y2="12" stroke="#ffe080"
              strokeWidth="0.8" strokeDasharray="2 2" opacity="0.75" />
        <text x="50" y="9" fill="#ffe080" fontSize="6.5"
              textAnchor="middle" fontWeight="800">gap</text>

        {/* 커서 */}
        <polygon
          points="50,22 53.5,30 46.5,30"
          fill={color} stroke="#ffffff" strokeWidth="0.6"
        />
        {/* 회전 지시 */}
        <text x="22" y="26" fill="#a0d8f0" fontSize="11"
              fontWeight="900" textAnchor="middle">↺</text>
        <text x="78" y="26" fill="#a0d8f0" fontSize="11"
              fontWeight="900" textAnchor="middle">↻</text>
      </svg>
    </div>
  );
}

function arcPath(cxv, cyv, rIn, rOut, startDeg, endDeg) {
  const toRad = d => d * Math.PI / 180;
  const x0 = cxv + Math.cos(toRad(startDeg)) * rOut;
  const y0 = cyv + Math.sin(toRad(startDeg)) * rOut;
  const x1 = cxv + Math.cos(toRad(endDeg))   * rOut;
  const y1 = cyv + Math.sin(toRad(endDeg))   * rOut;
  const x2 = cxv + Math.cos(toRad(endDeg))   * rIn;
  const y2 = cyv + Math.sin(toRad(endDeg))   * rIn;
  const x3 = cxv + Math.cos(toRad(startDeg)) * rIn;
  const y3 = cyv + Math.sin(toRad(startDeg)) * rIn;
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return [
    `M ${x0} ${y0}`,
    `A ${rOut} ${rOut} 0 ${largeArc} 1 ${x1} ${y1}`,
    `L ${x2} ${y2}`,
    `A ${rIn} ${rIn} 0 ${largeArc} 0 ${x3} ${y3}`,
    'Z',
  ].join(' ');
}

function PhaseTimeline({ current }) {
  const phases = [
    { key: 'JAZZ',      label: '재즈',   color: '#e8b648' },
    { key: 'CLASSICAL', label: '클래식', color: '#f0e0a8' },
    { key: 'HIPHOP',    label: '블록',   color: '#ff9030' },
    { key: 'ROCK',      label: '록',     color: '#e64040' },
    { key: 'EDM',       label: 'EDM',    color: '#ff40c0' },
  ];
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      gap: 10, flexWrap: 'wrap',
      borderTop: '1px solid rgba(72,96,120,0.35)',
      paddingTop: 8, width: '100%',
    }}>
      {phases.map((p, i) => (
        <div key={p.key} style={{
          display: 'flex', alignItems: 'center', gap: 4,
          fontFamily: FONT_NUMERIC, fontSize: fsize(11),
          color: p.key === current ? p.color : '#7090a0',
          opacity: p.key === current ? 1 : 0.55,
          textShadow: SHADOW_TEXT,
        }}>
          <span style={{
            width: 7, height: 7, borderRadius: '50%',
            background: p.color,
            boxShadow: p.key === current ? `0 0 6px ${p.color}` : 'none',
          }} />
          <span style={{ whiteSpace: 'nowrap' }}>{p.label}</span>
          {i < phases.length - 1 && (
            <span style={{ color: '#506878', marginLeft: 2 }}>→</span>
          )}
        </div>
      ))}
    </div>
  );
}

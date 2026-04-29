import { FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT, pixelBorder, fsize } from './tokens.js';

/**
 * HEX 조작 가이드 박스 — Countdown 중 + 에셋 로딩 중 공통.
 * (MiniScene/PhaseTimeline 등 phase 의존 시각요소는 Countdown에만)
 */
export function Tutorial() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'stretch',
      gap: 14,
      background: 'rgba(5,8,14,0.92)',
      padding: '18px 26px',
      minWidth: 520, maxWidth: 620,
      ...pixelBorder('#486078', 2),
    }}>
      <div style={{
        fontFamily: FONT_NUMERIC, fontSize: fsize(13),
        color: '#d0e0ec', letterSpacing: 0.5, lineHeight: 1.5,
        textShadow: SHADOW_TEXT,
      }}>
        다가오는 벽의 <b style={{ color: '#ffe080' }}>빈 틈(gap)</b>에 커서를 맞춰 통과하세요.
        부딪히면 1초 무적 후 콤보 초기화. 엣지 스쳐 통과하면 <b style={{ color: '#ffe080' }}>근접 보너스</b>.
      </div>

      <div style={{
        borderTop: '1px solid rgba(72,96,120,0.35)',
        paddingTop: 10,
        display: 'grid',
        gridTemplateColumns: '120px 1fr auto',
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
    </div>
  );
}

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

import { FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT, pixelBorder, fsize } from './tokens.js';

/**
 * 게임 조작 가이드 박스 — Countdown 중 + 에셋 로딩 중 공통으로 노출.
 */
export function Tutorial() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', gap: 10,
      background: 'rgba(10,6,2,0.92)',
      padding: '16px 24px',
      minWidth: 460, maxWidth: 580,
      ...pixelBorder('#8a6a28', 2),
    }}>
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(14),
        letterSpacing: 3, color: '#ffe080',
        textShadow: SHADOW_TEXT, textAlign: 'center',
        paddingBottom: 6,
        borderBottom: '1px solid rgba(138,106,40,0.5)',
      }}>
        60초 내로 GOAL 까지 달려가기
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: '120px 1fr',
        columnGap: 12, rowGap: 6,
        alignItems: 'center',
      }}>
        <KeyCell keys={['Space', '↑']} />
        <LabelCell color="#ffe080">점프 (한 번씩 눌러서 점프)</LabelCell>

        <KeyCell keys={['Astral 중']} />
        <LabelCell color="#8ab8d4">방향 토글 (상/하 비행)</LabelCell>

        <KeyCell keys={['Esc']} />
        <LabelCell color="#a89070">일시정지</LabelCell>
      </div>

      <div style={{
        paddingTop: 8,
        borderTop: '1px solid rgba(72,96,120,0.35)',
        display: 'flex', flexDirection: 'column', gap: 3,
      }}>
        <ObstacleRow icon="🔥🔺🟣" label="파이어볼·스파이크·오브" color="#ff8080" desc="장애물 (점프 회피)" />
        <ObstacleRow icon="🪙" label="코인" color="#ffe080" desc="수집 · 콤보+점수" />
      </div>
    </div>
  );
}

function KeyCell({ keys }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'flex-end' }}>
      {keys.map((k, i) => <Key key={i}>{k}</Key>)}
    </div>
  );
}

function LabelCell({ color, children }) {
  return (
    <span style={{
      fontFamily: FONT_DISPLAY, fontSize: fsize(13),
      fontWeight: 700, letterSpacing: 1, color,
      textShadow: SHADOW_TEXT, whiteSpace: 'nowrap',
    }}>
      {children}
    </span>
  );
}

function Key({ children }) {
  return (
    <span style={{
      display: 'inline-block',
      minWidth: 22, padding: '3px 8px',
      background: 'rgba(40,26,10,0.92)',
      color: '#ffe8b0',
      fontFamily: FONT_NUMERIC, fontSize: fsize(12),
      fontWeight: 700, letterSpacing: 0.5,
      textAlign: 'center', textShadow: SHADOW_TEXT,
      whiteSpace: 'nowrap',
      ...pixelBorder('#c8a060', 1),
    }}>
      {children}
    </span>
  );
}

function ObstacleRow({ icon, label, color, desc }) {
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: '68px 1fr auto',
      columnGap: 10,
      alignItems: 'center',
      fontFamily: FONT_NUMERIC, fontSize: fsize(11),
      color: '#c0a890', letterSpacing: 0.5,
      textShadow: SHADOW_TEXT,
    }}>
      <span style={{ fontSize: fsize(13), textAlign: 'center', whiteSpace: 'nowrap' }}>{icon}</span>
      <span style={{ whiteSpace: 'nowrap' }}>{label}</span>
      <span style={{ color, fontWeight: 700, whiteSpace: 'nowrap' }}>{desc}</span>
    </div>
  );
}

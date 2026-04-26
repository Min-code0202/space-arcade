// ── 공통 HUD 위젯: Panel / Stat / Divider / SegmentBar ─
import {
  FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT, PANEL_BG,
  cx, cy, fsize, pixelBorder, cpadV, cpadH,
} from './tokens.js';

export function Panel({ children, borderColor, pulse }) {
  return (
    <div style={{
      background: PANEL_BG,
      padding: `${cpadV(8)} ${cpadH(14)}`,
      ...pixelBorder(borderColor, 2),
      animation: pulse ? 'timerPulse 0.55s ease-in-out infinite' : undefined,
      transition: 'transform 0.12s ease-out',
      transform: pulse ? 'scale(1.06)' : 'scale(1)',
    }}>
      {children}
    </div>
  );
}

export function Stat({ label, value, valueColor, pop, animKey, minWidth = 62 }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      lineHeight: 1, minWidth,
      flexShrink: 0,
    }}>
      <div style={{
        fontFamily: FONT_DISPLAY, fontSize: fsize(10),
        letterSpacing: 1, color: '#b08848',
        marginBottom: 3, textShadow: SHADOW_TEXT,
        whiteSpace: 'nowrap',
      }}>
        {label}
      </div>
      <div
        key={pop ? animKey : undefined}
        style={{
          fontFamily: FONT_NUMERIC, fontSize: fsize(20),
          fontWeight: 900, color: valueColor,
          letterSpacing: 1, textShadow: SHADOW_TEXT,
          animation: pop ? 'comboBreakPop 0.7s ease-out forwards' : undefined,
          whiteSpace: 'nowrap',
        }}
      >
        {value}
      </div>
    </div>
  );
}

export function Divider() {
  return (
    <div style={{ width: 1, alignSelf: 'stretch', background: 'rgba(120,90,50,0.45)' }} />
  );
}

export function SegmentBar({ progress, color }) {
  const TOTAL  = 40;
  const filled = Math.round(progress * TOTAL);
  return (
    <div style={{
      position: 'absolute', top: cy(54), left: cx(18), right: cx(18),
      display: 'flex', gap: 2,
    }}>
      {Array.from({ length: TOTAL }, (_, i) => (
        <div key={i} style={{
          flex: 1, height: cy(7),
          background: i < filled ? color : 'rgba(36,24,8,0.72)',
          outline: '1px solid rgba(80,55,15,0.38)',
        }} />
      ))}
    </div>
  );
}

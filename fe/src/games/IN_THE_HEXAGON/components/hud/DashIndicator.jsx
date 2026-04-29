import {
  FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT,
  PANEL_BG, pixelBorder, fsize,
} from './tokens.js';

// ── B1 대시 쿨다운 + B2 가속 표시 ────────────────
// px 고정 — 작은 화면에서도 안정 배치
export function DashIndicator({ dashCooldown, dashMax, boosting, countdownActive, victoryActive, paused }) {
  if (countdownActive || victoryActive || paused) return null;
  const ready = dashCooldown <= 0.001;
  const progress = dashMax > 0 ? Math.max(0, Math.min(1, 1 - dashCooldown / dashMax)) : 1;

  return (
    <div style={{
      position: 'absolute', bottom: 12, left: '50%',
      transform: 'translateX(-50%)',
      display: 'flex', gap: 8, alignItems: 'center',
      pointerEvents: 'none',
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8,
        background: PANEL_BG,
        padding: '6px 12px',
        ...pixelBorder(ready ? '#ffe080' : '#486078', 2),
        opacity: ready ? 1 : 0.75,
      }}>
        <svg width="18" height="18" viewBox="0 0 32 32" style={{ display: 'block', flexShrink: 0 }}>
          <circle cx="16" cy="16" r="13" fill="none"
                  stroke="rgba(72,96,120,0.5)" strokeWidth="3" />
          <circle cx="16" cy="16" r="13" fill="none"
                  stroke={ready ? '#ffe080' : '#a0d8f0'} strokeWidth="3"
                  strokeDasharray={`${progress * 81.68} 81.68`}
                  transform="rotate(-90 16 16)" strokeLinecap="round" />
        </svg>
        <div style={{
          fontFamily: FONT_DISPLAY, fontSize: fsize(11),
          letterSpacing: 1, color: ready ? '#ffe080' : '#7090a0',
          textShadow: SHADOW_TEXT,
          whiteSpace: 'nowrap',
          animation: ready ? 'timerPulse 1.2s ease-in-out infinite' : undefined,
        }}>
          Space 대시
        </div>
        {!ready && (
          <div style={{
            fontFamily: FONT_NUMERIC, fontSize: fsize(11),
            color: '#a0d8f0', letterSpacing: 1, textShadow: SHADOW_TEXT,
            minWidth: 28, whiteSpace: 'nowrap',
          }}>
            {dashCooldown.toFixed(1)}s
          </div>
        )}
      </div>

      <div style={{
        background: PANEL_BG,
        padding: '6px 12px',
        ...pixelBorder(boosting ? '#ff80d0' : '#486078', 2),
        opacity: boosting ? 1 : 0.55,
        transition: 'opacity 0.12s ease-out',
      }}>
        <div style={{
          fontFamily: FONT_DISPLAY, fontSize: fsize(11),
          letterSpacing: 1, color: boosting ? '#ff80d0' : '#7090a0',
          textShadow: SHADOW_TEXT, whiteSpace: 'nowrap',
        }}>
          Shift 가속
        </div>
      </div>
    </div>
  );
}

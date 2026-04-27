import { Panel, Stat, Divider } from './primitives.jsx';
import {
  FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT,
  PHASE_LABEL, phaseKey, fsize,
} from './tokens.js';

// 상단 바: 타이머 · 페이즈 라벨 · 콤보/점수
// grid 3열 (1fr auto 1fr) — 페이즈 라벨 항상 정확히 중앙
export function TopBar({ elapsedMs, combo, coinScore, missCount, phase, comboBreak }) {
  const remaining = Math.max(0, 60 - elapsedMs / 1000);
  const timerStr  = remaining.toFixed(1);
  const isUrgent  = remaining <= 10;
  const color     = phaseKey(phase);

  return (
    <div style={{
      position: 'absolute', top: 10, left: 12, right: 12,
      display: 'grid',
      gridTemplateColumns: '1fr auto 1fr',
      alignItems: 'start',
      gap: 8,
    }}>
      <div style={{ justifySelf: 'start' }}>
        <Panel borderColor={isUrgent ? '#ff4a20' : '#8a6a28'} pulse={isUrgent}>
          <div style={{
            fontFamily: FONT_NUMERIC,
            fontSize: fsize(26),
            color: isUrgent ? '#ff5030' : '#ffd878',
            letterSpacing: 1, lineHeight: 1, textShadow: SHADOW_TEXT,
            minWidth: 80, textAlign: 'center',
            whiteSpace: 'nowrap',
          }}>
            {timerStr}<span style={{ fontSize: '0.55em', opacity: 0.6, marginLeft: 2 }}>s</span>
          </div>
        </Panel>
      </div>

      <div style={{ justifySelf: 'center' }}>
        <Panel borderColor={color}>
          <div style={{
            fontFamily: FONT_DISPLAY,
            fontSize: fsize(15),
            fontWeight: 700, letterSpacing: 3, color,
            textTransform: 'uppercase',
            textShadow: SHADOW_TEXT, lineHeight: 1,
            minWidth: 110, textAlign: 'center',
            whiteSpace: 'nowrap',
          }}>
            {PHASE_LABEL[phase] ?? phase}
          </div>
        </Panel>
      </div>

      <div style={{ justifySelf: 'end' }}>
        <Panel borderColor={comboBreak ? '#ff2020' : '#8a6a28'} pulse={comboBreak}>
          <div style={{
            display: 'flex', gap: 10, alignItems: 'center',
            whiteSpace: 'nowrap',
          }}>
            <Stat
              label="콤보"
              value={comboBreak ? '미스' : `×${combo}`}
              valueColor={
                comboBreak ? '#ff3020'
                : combo >= 10 ? '#ffe080'
                : combo >=  5 ? '#ffc040'
                : combo >   0 ? '#c8a060'
                :                '#785830'
              }
              pop={comboBreak}
              animKey={missCount}
              minWidth={62}
            />
            <Divider />
            <Stat label="점수" value={coinScore.toLocaleString()} valueColor="#d8b070" minWidth={86} />
          </div>
        </Panel>
      </div>
    </div>
  );
}

import { Panel, Stat, Divider } from './primitives.jsx';
import { DIFF } from '../../game/constants.js';
import {
  FONT_DISPLAY, FONT_NUMERIC, SHADOW_TEXT,
  PHASE_LABEL, phaseKey, fsize,
} from './tokens.js';

// ── 상단 바: 타이머 · 페이즈 라벨 · 콤보/점수/근접 ─
// flex 레이아웃 — justifyContent: space-between + 중앙 auto-stretch
// 작은 화면에서 폰트 floor 덕분에 최소 크기 유지, 패널 자체 overflow 가능
export function TopBar({
  elapsedMs, combo, coinScore, missCount, closeCallCount,
  phase, comboBreak,
}) {
  // DIFF.DURATION(72s) 기준 — 이전 60s 하드코딩은 EDM 12→24s 확장 후 HUD가 0초 후에도 12초 더 진행하던 버그
  const remaining = Math.max(0, (DIFF.DURATION - elapsedMs) / 1000);
  const timerStr  = remaining.toFixed(1);
  const isUrgent  = remaining <= 10;
  const color     = phaseKey(phase);

  // grid 3등분 — 타이머 좌, 페이즈 정확히 중앙, 콤보/점수 우
  // 중앙 cell 은 auto (natural width) 로 정확 센터, 좌/우 cell 은 1fr (flex)
  return (
    <div style={{
      position: 'absolute', top: 10, left: 12, right: 12,
      display: 'grid',
      gridTemplateColumns: '1fr auto 1fr',
      alignItems: 'start',
      gap: 8,
    }}>
      <div style={{ justifySelf: 'start' }}>
        <Panel borderColor={isUrgent ? '#ff4a20' : '#486078'} pulse={isUrgent}>
          <div style={{
            fontFamily: FONT_NUMERIC,
            fontSize: fsize(26),
            color: isUrgent ? '#ff5030' : '#c8e0f0',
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
            fontWeight: 700, letterSpacing: 2, color,
            textShadow: SHADOW_TEXT, lineHeight: 1,
            minWidth: 110, textAlign: 'center',
            whiteSpace: 'nowrap',
          }}>
            {PHASE_LABEL[phase] ?? phase}
          </div>
        </Panel>
      </div>

      <div style={{ justifySelf: 'end' }}>
        <Panel borderColor={comboBreak ? '#ff2020' : '#486078'} pulse={comboBreak}>
          <div style={{
            display: 'flex', gap: 8, alignItems: 'center',
            whiteSpace: 'nowrap',
          }}>
            <Stat
              label="콤보"
              value={comboBreak ? '미스' : `×${combo}`}
              valueColor={
                comboBreak ? '#ff3020'
                : combo >= 20 ? '#ffe080'
                : combo >= 10 ? '#a0d8f0'
                : combo >   0 ? '#7090a0'
                :                '#45586a'
              }
              pop={comboBreak}
              animKey={missCount}
              minWidth={56}
            />
            <Divider />
            <Stat label="점수" value={coinScore.toLocaleString()} valueColor="#a0c8e8" minWidth={72} />
            <Divider />
            <Stat
              label="근접"
              value={closeCallCount}
              valueColor={closeCallCount > 0 ? '#ffe080' : '#45586a'}
              minWidth={40}
            />
          </div>
        </Panel>
      </div>
    </div>
  );
}

import { SegmentBar } from './hud/primitives.jsx';
import { phaseKey } from './hud/tokens.js';
import { useHitFeedback } from './hud/useHitFeedback.js';
import { HitFlash } from './hud/HitFlash.jsx';
import { TopBar } from './hud/TopBar.jsx';
import { PhaseAnnounce } from './hud/PhaseAnnounce.jsx';
import { Countdown } from './hud/Countdown.jsx';
import { VictoryBanner } from './hud/VictoryBanner.jsx';
import { MilestonePopup } from './hud/MilestonePopup.jsx';
import { PhaseClearPopup } from './hud/PhaseClearPopup.jsx';
import { PauseOverlay } from './hud/PauseOverlay.jsx';

// HUD composer — 서브컴포넌트 합성
export function HUD({
  elapsedMs, combo, coinScore, missCount,
  phase, phaseChanged,
  victoryActive, victoryReason,
  milestoneEvent, phaseClearEvent,
  paused,
  countdown,
}) {
  const { comboBreak, hitFlash } = useHitFeedback(missCount);
  const progress = Math.min(1, elapsedMs / 60000);
  const color    = phaseKey(phase);

  return (
    <div style={{
      position: 'absolute', inset: 0,
      pointerEvents: 'none',
      containerType: 'size',
    }}>
      <HitFlash missCount={missCount} hitFlash={hitFlash} />

      <TopBar
        elapsedMs={elapsedMs}
        combo={combo}
        coinScore={coinScore}
        missCount={missCount}
        phase={phase}
        comboBreak={comboBreak}
      />

      <SegmentBar progress={progress} color={color} />

      <PhaseAnnounce    phaseChanged={phaseChanged} victoryActive={victoryActive} />
      <MilestonePopup   milestoneEvent={milestoneEvent} />
      <PhaseClearPopup  phaseClearEvent={phaseClearEvent} />
      <Countdown        countdown={countdown} phase={phase} />
      <VictoryBanner    victoryActive={victoryActive} victoryReason={victoryReason} />
      <PauseOverlay     paused={paused} />
    </div>
  );
}

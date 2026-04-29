import { SegmentBar } from './hud/primitives.jsx';
import { phaseKey } from './hud/tokens.js';
import { DIFF } from '../game/constants.js';
import { useHitFeedback } from './hud/useHitFeedback.js';
import { HitFlash } from './hud/HitFlash.jsx';
import { TopBar } from './hud/TopBar.jsx';
import { PhaseAnnounce } from './hud/PhaseAnnounce.jsx';
import { PhaseUpcomingBanner } from './hud/PhaseUpcomingBanner.jsx';
import { FinaleBanner } from './hud/FinaleBanner.jsx';
import { MilestonePopup } from './hud/MilestonePopup.jsx';
import { PauseOverlay } from './hud/PauseOverlay.jsx';
import { Countdown } from './hud/Countdown.jsx';
import { DashIndicator } from './hud/DashIndicator.jsx';
import { PhaseClearPopup } from './hud/PhaseClearPopup.jsx';
import { VictoryBanner } from './hud/VictoryBanner.jsx';

// ── HUD composer ──────────────────────────────────
// R2: 서브컴포넌트 합성만 담당. 개별 UI 로직은 src/components/hud/ 에 위치.
export function HUD({
  elapsedMs, combo, coinScore, missCount, closeCallCount = 0,
  phase, phaseChanged, phaseUpcoming, paused, milestoneEvent,
  finaleActive, victoryActive,
  dashCooldown = 0, dashMax = 2.8, boosting = false,
  phaseClearEvent,
  countdown,
}) {
  const { comboBreak, hitFlash } = useHitFeedback(missCount);
  const progress = Math.min(1, elapsedMs / DIFF.DURATION);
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
        closeCallCount={closeCallCount}
        phase={phase}
        comboBreak={comboBreak}
      />

      <SegmentBar progress={progress} color={color} />

      <PhaseAnnounce        phaseChanged={phaseChanged}   victoryActive={victoryActive} />
      <PhaseUpcomingBanner  phaseUpcoming={phaseUpcoming} victoryActive={victoryActive}
                            countdownActive={countdown?.active} />
      {/* victory 중엔 FinaleBanner 숨김 (큰 셋 종료 배너로 전환) */}
      <FinaleBanner         finaleActive={finaleActive && !victoryActive} />
      <VictoryBanner        victoryActive={victoryActive} />
      <MilestonePopup       milestoneEvent={milestoneEvent} />
      <PhaseClearPopup      phaseClearEvent={phaseClearEvent} />
      <PauseOverlay         paused={paused} />
      <Countdown            countdown={countdown} phase={phase} />
      <DashIndicator        dashCooldown={dashCooldown} dashMax={dashMax}
                            boosting={boosting}
                            countdownActive={countdown?.active}
                            victoryActive={victoryActive} paused={paused} />
    </div>
  );
}

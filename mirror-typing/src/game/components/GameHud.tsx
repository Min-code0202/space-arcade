import { useEffect, useRef, useState } from "react";
import type { FeedbackState, RoundNumber } from "../types";

type GameHudProps = {
  currentRound: RoundNumber;
  totalRounds: number;
  roundTitle: string;
  score: number;
  combo: number;
  comboMultiplier: number;
  maxCombo: number;
  perfectCount: number;
  currentQuestionIndex: number;
  totalQuestions: number;
  feedbackState: FeedbackState;
  timeLeftRatio: number;
  comboBreakFlash: number;
};

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

function useScoreRollup(value: number): number {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const startRef = useRef(performance.now());

  useEffect(() => {
    fromRef.current = display;
    startRef.current = performance.now();
    const duration = 360;
    let raf = 0;
    const step = () => {
      const t = Math.min(1, (performance.now() - startRef.current) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(fromRef.current + (value - fromRef.current) * eased);
      setDisplay(next);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return display;
}

export function GameHud({
  currentRound,
  totalRounds,
  roundTitle,
  score,
  combo,
  comboMultiplier,
  maxCombo,
  perfectCount,
  currentQuestionIndex,
  totalQuestions,
  feedbackState,
  timeLeftRatio,
  comboBreakFlash
}: GameHudProps) {
  const safeTimeLeftRatio = clamp01(timeLeftRatio);
  const timeHue = Math.round(8 + safeTimeLeftRatio * 112);
  const timeDanger = safeTimeLeftRatio < 0.3;
  const displayScore = useScoreRollup(score);
  const [breakKey, setBreakKey] = useState(0);

  useEffect(() => {
    if (comboBreakFlash === 0) return;
    setBreakKey((prev) => prev + 1);
  }, [comboBreakFlash]);

  const feedbackText = feedbackState === "correct" ? "CORRECT" : feedbackState === "wrong" ? "WRONG" : "READY";
  const feedbackClass =
    feedbackState === "correct"
      ? "hud-feedback hud-feedback-correct"
      : feedbackState === "wrong"
        ? "hud-feedback hud-feedback-wrong"
        : "hud-feedback hud-feedback-idle";

  const pips = Array.from({ length: totalQuestions }, (_, idx) => {
    const state = idx < currentQuestionIndex ? "filled" : idx === currentQuestionIndex ? "active" : "empty";
    return state;
  });

  const comboLevel = combo >= 7 ? "max" : combo >= 5 ? "high" : combo >= 3 ? "mid" : "low";

  return (
    <section className={`hud-wrap ${timeDanger ? "hud-danger" : ""}`}>
      <div className="hud-timebar-wrap" style={{ ["--time-hue" as string]: `${timeHue}` }}>
        <div className={`hud-timebar ${timeDanger ? "hud-timebar-danger" : ""}`}>
          <div className="hud-timebar-fill" style={{ width: `${safeTimeLeftRatio * 100}%` }} />
        </div>
      </div>

      <div className="hud-row">
        <div className="hud-left">
          <span className="hud-label">ROUND</span>
          <span className="hud-value hud-round-value">
            {currentRound}/{totalRounds}
          </span>
          <span className="hud-sep">·</span>
          <span className="hud-round-title">{roundTitle}</span>
          <span className="hud-sep">·</span>
          <span className="hud-progress-inline">
            {Math.min(totalQuestions, currentQuestionIndex + 1)}/{totalQuestions}
          </span>
        </div>

        <div className="hud-center">
          <span className={feedbackClass}>{feedbackText}</span>
          {combo >= 3 ? (
            <span className={`hud-combo hud-combo-${comboLevel}`}>
              <span className="hud-combo-count">{combo}</span>
              <span className="hud-combo-x">×</span>
              <span className="hud-combo-mult">{comboMultiplier.toFixed(1)}</span>
            </span>
          ) : null}
        </div>

        <div className="hud-right">
          <span className="hud-label">SCORE</span>
          <span className={`hud-score ${combo >= 5 ? "hud-score-hot" : ""}`}>{displayScore}</span>
        </div>
      </div>

      <div className="hud-pips">
        {pips.map((state, idx) => (
          <span key={`${currentRound}-${idx}`} className={`hud-pip hud-pip-${state}`} aria-hidden />
        ))}
      </div>

      {maxCombo > 0 || perfectCount > 0 ? (
        <div className="hud-sub">
          {maxCombo >= 3 ? <span className="hud-sub-chip">MAX COMBO {maxCombo}</span> : null}
          {perfectCount > 0 ? <span className="hud-sub-chip hud-sub-chip-perfect">PERFECT {perfectCount}</span> : null}
        </div>
      ) : null}

      {breakKey > 0 ? (
        <div key={`break-${breakKey}`} className="hud-combo-break" aria-hidden>
          COMBO BROKEN
        </div>
      ) : null}
    </section>
  );
}

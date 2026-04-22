import type { FeedbackState } from "../types";

type GameHudProps = {
  currentRound: 1 | 2;
  score: number;
  currentQuestionIndex: number;
  totalQuestions: number;
  feedbackState: FeedbackState;
  timeLeftRatio: number;
  scoreGainFlash: { key: number; value: number } | null;
};

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

export function GameHud({ currentRound, score, currentQuestionIndex, totalQuestions, feedbackState, timeLeftRatio, scoreGainFlash }: GameHudProps) {
  const stageProgress = totalQuestions > 0 ? Math.min(1, currentQuestionIndex / totalQuestions) : 0;
  const safeTimeLeftRatio = clamp01(timeLeftRatio);
  const timeHue = Math.round(8 + safeTimeLeftRatio * 112);

  const feedbackText = feedbackState === "correct" ? "CORRECT" : feedbackState === "wrong" ? "WRONG" : "READY";
  const feedbackClass =
    feedbackState === "correct"
      ? "game-hud-feedback game-hud-feedback-correct"
      : feedbackState === "wrong"
        ? "game-hud-feedback game-hud-feedback-wrong"
        : "game-hud-feedback game-hud-feedback-idle";

  return (
    <section className="game-hud">
      <div className="game-hud-strip">
        <div className="game-hud-segment">
          <span className="game-hud-label">ROUND</span>
          <span className="game-hud-value">{currentRound}/2</span>
        </div>

        <div className="game-hud-segment game-hud-segment-center game-hud-score-segment">
          <span className="game-hud-label game-hud-score-label">SCORE</span>
          <span className="game-hud-value game-hud-score-value">{score}</span>
          {scoreGainFlash !== null ? (
            <span key={`score-gain-${scoreGainFlash.key}`} className="game-hud-score-float">
              +{scoreGainFlash.value}
            </span>
          ) : null}
        </div>

        <div className="game-hud-segment game-hud-progress-segment">
          <div className="game-hud-progress-meta">
            <span>PROGRESS</span>
            <span>
              {Math.min(totalQuestions, currentQuestionIndex + 1)}/{totalQuestions}
            </span>
          </div>
          <div className="game-hud-progress-track">
            <div className="game-hud-progress-fill" style={{ width: `${stageProgress * 100}%` }} />
          </div>

          <div className="game-hud-time-meta">
            <span>TIME LEFT</span>
            <span>{Math.round(safeTimeLeftRatio * 100)}%</span>
          </div>
          <div
            className={`game-hud-time-track ${safeTimeLeftRatio < 0.32 ? "game-hud-time-track-danger" : ""}`}
            style={{ ["--time-left-hue" as string]: `${timeHue}` }}
          >
            <div className="game-hud-time-fill" style={{ width: `${safeTimeLeftRatio * 100}%` }} />
          </div>
        </div>
      </div>

      <div className="game-hud-feedback-row">
        <span className="game-hud-feedback-label">STATE</span>
        <span className={feedbackClass}>{feedbackText}</span>
      </div>
    </section>
  );
}

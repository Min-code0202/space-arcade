import type { FeedbackState } from "../types";

type GameHudProps = {
  currentRound: 1 | 2;
  score: number;
  currentQuestionIndex: number;
  totalQuestions: number;
  feedbackState: FeedbackState;
};

export function GameHud({ currentRound, score, currentQuestionIndex, totalQuestions, feedbackState }: GameHudProps) {
  const progress = totalQuestions > 0 ? Math.min(1, currentQuestionIndex / totalQuestions) : 0;
  const feedbackText = feedbackState === "correct" ? "정답" : feedbackState === "wrong" ? "오답" : "대기";
  const feedbackClass =
    feedbackState === "correct"
      ? "game-hud-feedback game-hud-feedback-correct"
      : feedbackState === "wrong"
        ? "game-hud-feedback game-hud-feedback-wrong"
        : "game-hud-feedback game-hud-feedback-idle";

  return (
    <section className="game-hud">
      <div className="game-hud-row">
        <div className="game-hud-chip">
          <span className="game-hud-label">ROUND</span>
          <span className="game-hud-value">{currentRound}</span>
        </div>
        <div className="game-hud-chip">
          <span className="game-hud-label">SCORE</span>
          <span className="game-hud-value">{score}</span>
        </div>
        <div className="game-hud-chip">
          <span className="game-hud-label">STATE</span>
          <span className={feedbackClass}>{feedbackText}</span>
        </div>
        <div className="game-hud-progress-meta">
          <span>PROGRESS</span>
          <span>
            {Math.min(totalQuestions, currentQuestionIndex + 1)}/{totalQuestions}
          </span>
        </div>
      </div>
      <div className="game-hud-progress-track">
        <div className="game-hud-progress-fill" style={{ width: `${progress * 100}%` }} />
      </div>
    </section>
  );
}

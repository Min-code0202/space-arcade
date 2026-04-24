import type { OverlayState } from "../types";

type GameOverlayProps = {
  overlay: OverlayState;
  resultSuccess: boolean;
  resultScore: number;
  onMainButtonClick: () => void;
  isTutorialPlaying: boolean;
  tutorialIndex: number;
  tutorialTotal: number;
};

export function GameOverlay({
  overlay,
  resultSuccess,
  resultScore,
  onMainButtonClick,
  isTutorialPlaying,
  tutorialIndex,
  tutorialTotal
}: GameOverlayProps) {
  if (!overlay.visible) return null;

  return (
    <div className={`overlay-screen ${overlay.kind === "result" ? "overlay-screen-result" : ""}`}>
      <div className={`overlay-card ${overlay.kind === "result" ? "overlay-card-result" : ""}`}>
        <h1 className={`overlay-title ${resultSuccess ? "overlay-title-success" : ""}`}>{overlay.title}</h1>
        {overlay.kind === "result" ? <div className="overlay-sub">최종 점수</div> : null}
        {overlay.kind === "result" ? <div className="overlay-score">{resultScore}</div> : null}
        <p className="overlay-text">{overlay.text}</p>
        {isTutorialPlaying ? <div className="overlay-progress">자동 진행 중... ({tutorialIndex + 1}/{tutorialTotal})</div> : null}
        {overlay.button ? (
          <button type="button" onClick={onMainButtonClick} className="overlay-button">
            {overlay.button}
          </button>
        ) : null}
      </div>
    </div>
  );
}

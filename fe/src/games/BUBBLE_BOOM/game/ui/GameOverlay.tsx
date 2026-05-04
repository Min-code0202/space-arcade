import type { OverlayState } from "../types";
import { BUBBLE_BOOM_ASSETS } from "../../assets";

const bubbleImgUrl = BUBBLE_BOOM_ASSETS.bubble;

type GameOverlayProps = {
  overlay: OverlayState;
  resultSuccess: boolean;
  resultScore: number;
  onMainButtonClick: () => void;
  isTutorialPlaying: boolean;
  tutorialCountdown: number;
};

export function GameOverlay({
  overlay,
  resultSuccess,
  resultScore,
  onMainButtonClick,
  isTutorialPlaying,
  tutorialCountdown,
}: GameOverlayProps) {
  if (!overlay.visible) return null;

  const isTutorial = overlay.kind === "tutorial";

  return (
    <div
      className={`overlay-screen ${overlay.kind === "result" ? "overlay-screen-result" : ""}`}
    >
      <div
        className={`overlay-card ${overlay.kind === "result" ? "overlay-card-result" : ""} ${
          isTutorial ? "overlay-card-tutorial" : ""
        }`}
      >
        <h1
          className={`overlay-title ${resultSuccess ? "overlay-title-success" : ""}`}
        >
          {overlay.title}
        </h1>

        {/* 결과 화면 전용 */}
        {overlay.kind === "result" ? (
          <div className="overlay-sub">최종 점수</div>
        ) : null}
        {overlay.kind === "result" ? (
          <div className="overlay-score">{resultScore}</div>
        ) : null}

        {/* 튜토리얼 시각 데모: 방울을 순서대로 클릭하는 애니메이션 */}
        {isTutorial ? (
          <div className="tutorial-demo" aria-hidden>
            <div className="tutorial-bubbles">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className={`tutorial-bubble tutorial-bubble-${n}`}>
                  <img src={bubbleImgUrl} alt="" />
                  <span>{n}</span>
                </div>
              ))}
              <div className="tutorial-cursor" aria-hidden>
                👆
              </div>
            </div>
          </div>
        ) : null}

        {/* 일반 오버레이 텍스트 */}
        {overlay.text ? <p className="overlay-text">{overlay.text}</p> : null}

        {/* 튜토리얼 카운트다운 */}
        {isTutorialPlaying ? (
          <div className="overlay-progress">
            {Math.max(0, tutorialCountdown)}초 뒤 시작
          </div>
        ) : null}

        {overlay.button ? (
          <button
            type="button"
            onClick={onMainButtonClick}
            className="overlay-button"
          >
            {overlay.button}
          </button>
        ) : null}
      </div>
    </div>
  );
}

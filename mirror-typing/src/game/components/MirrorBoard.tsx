import type { FeedbackState, WordPattern } from "../types";
import { ReflectionLayer } from "./ReflectionLayer";
import { WordLayer } from "./WordLayer";

type MirrorBoardProps = {
  currentRound: 1 | 2;
  word: string;
  pattern: WordPattern;
  wordPosition: number;
  feedbackState: FeedbackState;
  scoreGainFlash: { key: number; value: number } | null;
};

export function MirrorBoard({ currentRound, word, pattern, wordPosition, feedbackState, scoreGainFlash }: MirrorBoardProps) {
  const hasReflection = pattern === "with-reflection";
  const isRound1 = currentRound === 1;
  const sourceSide = isRound1 ? "top" : "bottom";
  const reflectionSide = isRound1 ? "bottom" : "top";
  const truthWorldClass = isRound1 ? "mirror-board-truth-top" : "mirror-board-truth-bottom";
  const mirrorOffset = 82;
  const mirrorBoost = Math.max(0, 1 - Math.abs(wordPosition - 50) / 50);
  const feedbackClass =
    feedbackState === "correct" ? "mirror-board-correct" : feedbackState === "wrong" ? "mirror-board-wrong" : "";

  return (
    <section
      className={`mirror-board mirror-board-round-${currentRound} ${truthWorldClass} ${feedbackClass}`.trim()}
      style={{ ["--mirror-boost" as string]: `${mirrorBoost}` }}
    >
      <div className="mirror-board-bg" />
      <div className="mirror-board-vignette" />
      <div className="mirror-board-feedback-flash" />
      {scoreGainFlash ? (
        <div key={`board-score-float-${scoreGainFlash.key}`} className="mirror-score-float">
          +{scoreGainFlash.value}
        </div>
      ) : null}

      <div className="mirror-world mirror-world-top">
        <div className="mirror-world-bg mirror-world-bg-top" />
        <div className="mirror-world-label">REAL WORLD</div>
      </div>

      <div className="mirror-core" aria-hidden>
        <div className="mirror-core-glow" />
        <div className="mirror-core-line" />
        <div className="mirror-core-distortion" />
        <div className="mirror-core-ripple mirror-core-ripple-up" />
        <div className="mirror-core-ripple mirror-core-ripple-down" />
        <div className="mirror-core-title">MIRROR GATE</div>
      </div>

      <div className="mirror-world mirror-world-bottom">
        <div className="mirror-world-bg mirror-world-bg-bottom" />
        <div className="mirror-world-label">REFLECTION WORLD</div>
      </div>

      <WordLayer text={word} wordPosition={wordPosition} visible mirrorOffset={mirrorOffset} side={sourceSide} />
      <ReflectionLayer
        text={word}
        wordPosition={wordPosition}
        visible={hasReflection}
        mirrorOffset={mirrorOffset}
        side={reflectionSide}
        distorted={!isRound1}
        flipped={isRound1}
        enterDelayMs={100}
      />
      {!hasReflection ? (
        <div className={`mirror-empty-state mirror-empty-state-${reflectionSide}`} aria-hidden>
          <div className="mirror-empty-fog" />
          <span className="mirror-shard mirror-shard-1" />
          <span className="mirror-shard mirror-shard-2" />
          <span className="mirror-shard mirror-shard-3" />
          <span className="mirror-shard mirror-shard-4" />
        </div>
      ) : null}
    </section>
  );
}

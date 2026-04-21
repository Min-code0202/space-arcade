import type { FeedbackState, WordPattern } from "../types";
import { ReflectionLayer } from "./ReflectionLayer";
import { WordLayer } from "./WordLayer";

type MirrorBoardProps = {
  currentRound: 1 | 2;
  word: string;
  pattern: WordPattern;
  wordPosition: number;
  feedbackState: FeedbackState;
};

export function MirrorBoard({ currentRound, word, pattern, wordPosition, feedbackState }: MirrorBoardProps) {
  const hasReflection = pattern === "with-reflection";
  const isRound1 = currentRound === 1;
  const sourceSide = isRound1 ? "top" : "bottom";
  const reflectionSide = isRound1 ? "bottom" : "top";
  const mirrorOffset = 82;
  const mirrorBoost = Math.max(0, 1 - Math.abs(wordPosition - 50) / 50);
  const feedbackClass =
    feedbackState === "correct" ? "mirror-board-correct" : feedbackState === "wrong" ? "mirror-board-wrong" : "";

  return (
    <section className={`mirror-board mirror-board-round-${currentRound} ${feedbackClass}`.trim()} style={{ ["--mirror-boost" as string]: `${mirrorBoost}` }}>
      <div className="mirror-board-bg" />
      <div className="mirror-board-vignette" />
      <div className="mirror-board-feedback-flash" />

      <div className="mirror-world mirror-world-top">
        <div className="mirror-world-label">REAL WORLD</div>
      </div>

      <div className="mirror-core" aria-hidden>
        <div className="mirror-core-glow" />
        <div className="mirror-core-line" />
        <div className="mirror-core-distortion" />
        <div className="mirror-core-title">MIRROR GATE</div>
      </div>

      <div className="mirror-world mirror-world-bottom">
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
      />
    </section>
  );
}

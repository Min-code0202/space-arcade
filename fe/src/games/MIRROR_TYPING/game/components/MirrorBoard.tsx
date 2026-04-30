import type { FeedbackState, RoundGimmick, RoundNumber, WordPattern } from "../types";
import { ReflectionLayer } from "./ReflectionLayer";
import { WordLayer } from "./WordLayer";

type MirrorBoardProps = {
  currentRound: RoundNumber;
  word: string;
  pattern: WordPattern;
  wordPosition: number;
  feedbackState: FeedbackState;
  scoreGainFlash: { key: number; value: number } | null;
  gimmick?: RoundGimmick;
  isWordSettled?: boolean;
};

export function MirrorBoard({
  currentRound,
  word,
  pattern,
  wordPosition,
  feedbackState,
  scoreGainFlash,
  gimmick = "none",
  isWordSettled = false
}: MirrorBoardProps) {
  const hasReflection = pattern === "with-reflection";
  const doubleReflection = gimmick === "double-reflection";
  const effectiveHasReflection = doubleReflection ? !hasReflection : hasReflection;
  const isRound1 = currentRound === 1;
  const sourceSide = isRound1 ? "top" : "bottom";
  const reflectionSide = isRound1 ? "bottom" : "top";
  const truthWorldClass = isRound1 ? "mirror-board-truth-top" : "mirror-board-truth-bottom";
  const mirrorOffset = 82;
  const mirrorBoost = Math.max(0, 1 - Math.abs(wordPosition - 50) / 50);
  const feedbackClass =
    feedbackState === "correct" ? "mirror-board-correct" : feedbackState === "wrong" ? "mirror-board-wrong" : "";
  const gimmickClass = gimmick !== "none" ? `mirror-board-gimmick-${gimmick}` : "";
  const reverseClass = !hasReflection ? "mirror-board-reverse" : "";

  const showBothReflections = doubleReflection && hasReflection;

  return (
    <section
      className={`mirror-board mirror-board-round-${currentRound} ${truthWorldClass} ${feedbackClass} ${gimmickClass} ${reverseClass}`.trim()}
      style={{ ["--mirror-boost" as string]: `${mirrorBoost}` }}
    >
      <div className="mirror-board-bg" />
      <div className="mirror-board-vignette" />
      {!hasReflection ? <div className="mirror-board-reverse-tint" aria-hidden /> : null}
      <div className="mirror-board-feedback-flash" />
      {scoreGainFlash ? (
        <div key={`board-score-float-${scoreGainFlash.key}`} className="mirror-score-float">
          +{scoreGainFlash.value}
        </div>
      ) : null}

      <div className="mirror-world mirror-world-top">
        <div className="mirror-world-bg mirror-world-bg-top" />
        <div className="mirror-world-label">{isRound1 ? "REAL WORLD" : "REFLECTION WORLD"}</div>
      </div>

      <div className="mirror-core" aria-hidden>
        <div className="mirror-core-glow" />
        <div className={`mirror-core-line ${!hasReflection ? "mirror-core-line-cracked" : ""}`} />
        <div className="mirror-core-distortion" />
        <div className="mirror-core-ripple mirror-core-ripple-up" />
        <div className="mirror-core-ripple mirror-core-ripple-down" />
        <div className="mirror-core-title">MIRROR GATE</div>
      </div>

      <div className="mirror-world mirror-world-bottom">
        <div className="mirror-world-bg mirror-world-bg-bottom" />
        <div className="mirror-world-label">{isRound1 ? "REFLECTION WORLD" : "REAL WORLD"}</div>
      </div>

      <WordLayer
        text={word}
        wordPosition={wordPosition}
        visible
        mirrorOffset={mirrorOffset}
        side={sourceSide}
        dimmed={isWordSettled}
      />
      <ReflectionLayer
        text={word}
        wordPosition={wordPosition}
        visible={effectiveHasReflection}
        mirrorOffset={mirrorOffset}
        side={reflectionSide}
        distorted={!isRound1}
        flipped={isRound1}
        enterDelayMs={100}
        dimmed={isWordSettled}
      />
      {showBothReflections ? (
        <ReflectionLayer
          text={word}
          wordPosition={wordPosition}
          visible
          mirrorOffset={mirrorOffset}
          side={sourceSide}
          distorted
          flipped={!isRound1}
          enterDelayMs={140}
          dimmed={isWordSettled}
        />
      ) : null}
      {!effectiveHasReflection ? (
        <div className={`mirror-empty-state mirror-empty-state-${reflectionSide}`} aria-hidden>
          <div className="mirror-empty-fog" />
          <span className="mirror-shard mirror-shard-1" />
          <span className="mirror-shard mirror-shard-2" />
          <span className="mirror-shard mirror-shard-3" />
          <span className="mirror-shard mirror-shard-4" />
        </div>
      ) : null}
      {gimmick === "shard-cover" ? (
        <div className="mirror-gimmick-shards" aria-hidden>
          <span className="mirror-gimmick-shard shard-a" />
          <span className="mirror-gimmick-shard shard-b" />
          <span className="mirror-gimmick-shard shard-c" />
        </div>
      ) : null}
    </section>
  );
}

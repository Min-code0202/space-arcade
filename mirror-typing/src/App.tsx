import { useEffect, useRef, useState } from "react";
import { BUTLER_DIALOG } from "./game/constants/butlerDialog";
import { ChapterIntro } from "./game/components/ChapterIntro";
import { ComboBadge } from "./game/components/ComboBadge";
import { GameHud } from "./game/components/GameHud";
import { InputPanel } from "./game/components/InputPanel";
import { IntroTutorialOverlay } from "./game/components/IntroTutorialOverlay";
import { MirrorBoard } from "./game/components/MirrorBoard";
import { NPCContainer } from "./game/components/NPCContainer";
import { useAudio } from "./game/hooks/useAudio";
import { useMirrorTypingGame } from "./game/hooks/useMirrorTypingGame";
import { usePhaseCountdown } from "./game/hooks/usePhaseCountdown";
import type { GameResult, RoundNumber } from "./game/types";

type AppProps = {
  onComplete?: (result: GameResult) => void;
};

function App({ onComplete }: AppProps) {
  const {
    gamePhase,
    currentRound,
    totalRounds,
    score,
    combo,
    maxCombo,
    comboMultiplier,
    perfectCount,
    currentQuestionIndex,
    currentWord,
    currentPattern,
    currentGimmick,
    currentRoundData,
    userInput,
    feedbackState,
    wordPosition,
    timeLeftRatio,
    inputMatchState,
    totalQuestions,
    isIntro,
    isNPCVisible,
    npcMessage,
    npcType,
    npcReaction,
    npcDialogCycle,
    scoreGainFlash,
    comboBreakFlash,
    result,
    setUserInput,
    startGame,
    beginPlay,
    startNextRound,
    judgeAnswer
  } = useMirrorTypingGame();

  const audio = useAudio();
  const [chapterIntroFor, setChapterIntroFor] = useState<RoundNumber | null>(null);
  const prevFeedbackRef = useRef(feedbackState);
  const completeFiredRef = useRef(false);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("mirror-typing:ready"));
  }, []);

  useEffect(() => {
    // eslint-disable-next-line no-console
    console.log("[app] render state:", { isIntro, gamePhase, chapterIntroFor });
  }, [isIntro, gamePhase, chapterIntroFor]);

  useEffect(() => {
    if (gamePhase !== "result") {
      completeFiredRef.current = false;
      return;
    }
    if (completeFiredRef.current) return;
    completeFiredRef.current = true;
    window.dispatchEvent(new CustomEvent("mirror-typing:complete", { detail: result }));
    onComplete?.(result);
  }, [gamePhase, onComplete, result]);

  useEffect(() => {
    if (isIntro) {
      audio.playBgm("ambient");
    } else if (gamePhase === "result") {
      audio.playBgm("result");
    } else if (currentRound === 3 && gamePhase === "playing") {
      audio.playBgm("round3");
    } else if (gamePhase === "playing") {
      audio.playBgm("ambient");
    }
  }, [audio, currentRound, gamePhase, isIntro]);

  useEffect(() => {
    if (prevFeedbackRef.current === feedbackState) return;
    if (feedbackState === "correct") {
      audio.playSfx("correct", { pitch: combo >= 5 ? 1.1 + Math.min(0.3, combo * 0.02) : 1 });
    } else if (feedbackState === "wrong") {
      audio.playSfx("wrong");
    }
    prevFeedbackRef.current = feedbackState;
  }, [audio, combo, feedbackState]);

  useEffect(() => {
    if (comboBreakFlash > 0) audio.playSfx("combo-break");
  }, [audio, comboBreakFlash]);

  const introCountdown = usePhaseCountdown({
    enabled: isIntro,
    seconds: 5,
    onComplete: () => {
      // eslint-disable-next-line no-console
      console.log("[app] intro countdown onComplete: setChapterIntroFor(1) + startGame()");
      setChapterIntroFor(1);
      startGame();
    }
  });

  useEffect(() => {
    if (gamePhase === "round-clear" && currentRound < totalRounds) {
      const nextRound = (currentRound + 1) as RoundNumber;
      setChapterIntroFor(nextRound);
    }
  }, [currentRound, gamePhase, totalRounds]);

  const chapterIntroCountdown = usePhaseCountdown({
    enabled: chapterIntroFor !== null && (gamePhase === "round-clear" || gamePhase === "chapter-intro"),
    seconds: 2,
    onComplete: () => {
      if (chapterIntroFor === null) return;
      if (gamePhase === "round-clear") startNextRound();
      else if (gamePhase === "chapter-intro") beginPlay();
      setChapterIntroFor(null);
    }
  });

  const handleSkipChapterIntro = () => {
    if (chapterIntroFor === null) return;
    if (gamePhase === "round-clear") startNextRound();
    else if (gamePhase === "chapter-intro") beginPlay();
    setChapterIntroFor(null);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Enter" && chapterIntroFor !== null) {
        event.preventDefault();
        handleSkipChapterIntro();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterIntroFor, gamePhase]);

  if (isIntro) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-[1320px] items-center px-4 py-8">
        <IntroTutorialOverlay countdown={introCountdown} />
      </main>
    );
  }

  if (gamePhase === "result") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-[1320px] items-center justify-center px-4 py-8">
        <section className="game-complete" aria-live="polite">
          <p className="game-complete-label">MIRROR TYPING COMPLETE</p>
          <p className="game-complete-score">{score}</p>
          <p className="game-complete-hint">다음 게임으로 넘어갑니다...</p>
        </section>
      </main>
    );
  }

  const chapterNarration = chapterIntroFor !== null ? BUTLER_DIALOG.chapters[chapterIntroFor] : "";
  const chapterTitle = chapterIntroFor !== null ? ROUND_TITLES[chapterIntroFor] : "";

  return (
    <main className="mx-auto min-h-screen w-full max-w-[1320px] px-4 py-5">
      <section className="game-layout mx-auto flex w-full max-w-[1180px] flex-col gap-3">
        <div className="top-command-row">
          <aside className="butler-wing">
            <NPCContainer
              visible={isNPCVisible && npcType === "hint"}
              mode="hint"
              message={npcMessage}
              reaction={npcReaction}
              speaking={isNPCVisible && npcType === "hint"}
              cycleKey={npcDialogCycle}
              dimSpeech={userInput.length > 0}
            />
          </aside>
          <div className="hud-wing">
            <GameHud
              currentRound={currentRound}
              totalRounds={totalRounds}
              roundTitle={currentRoundData.title}
              score={score}
              combo={combo}
              comboMultiplier={comboMultiplier}
              maxCombo={maxCombo}
              perfectCount={perfectCount}
              currentQuestionIndex={currentQuestionIndex}
              totalQuestions={totalQuestions}
              feedbackState={feedbackState}
              timeLeftRatio={timeLeftRatio}
              comboBreakFlash={comboBreakFlash}
            />
          </div>
        </div>

        <section className="game-stage">
          <MirrorBoard
            currentRound={currentRound}
            word={currentWord}
            pattern={currentPattern}
            wordPosition={wordPosition}
            feedbackState={feedbackState}
            scoreGainFlash={scoreGainFlash}
            gimmick={currentGimmick}
          />
          <InputPanel
            userInput={userInput}
            feedbackState={feedbackState}
            inputMatchState={inputMatchState}
            onChange={setUserInput}
            onSubmit={() => judgeAnswer(userInput)}
          />
          <ComboBadge combo={combo} comboBreakFlash={comboBreakFlash} />
        </section>
      </section>

      {chapterIntroFor !== null ? (
        <ChapterIntro
          round={chapterIntroFor}
          title={chapterTitle}
          narration={chapterNarration}
          countdown={chapterIntroCountdown}
          onSkip={handleSkipChapterIntro}
        />
      ) : null}
    </main>
  );
}

const ROUND_TITLES: Record<RoundNumber, string> = {
  1: "성의 복도",
  2: "반전된 세계",
  3: "깨진 거울"
};

export default App;

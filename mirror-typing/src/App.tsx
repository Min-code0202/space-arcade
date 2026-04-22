import { useEffect, useState } from "react";
import { GameHud } from "./game/components/GameHud";
import { InputPanel } from "./game/components/InputPanel";
import { IntroTutorialOverlay } from "./game/components/IntroTutorialOverlay";
import { MirrorBoard } from "./game/components/MirrorBoard";
import { NPCContainer } from "./game/components/NPCContainer";
import { ResultScreen } from "./game/components/ResultScreen";
import { useMirrorTypingGame } from "./game/hooks/useMirrorTypingGame";

function App() {
  const [introCountdown, setIntroCountdown] = useState(5);
  const [roundCountdown, setRoundCountdown] = useState(3);

  const {
    gamePhase,
    currentRound,
    score,
    currentQuestionIndex,
    currentWord,
    currentPattern,
    userInput,
    feedbackState,
    wordPosition,
    timeLeftRatio,
    inputMatchState,
    totalQuestions,
    remainQuestions,
    isIntro,
    isNPCVisible,
    npcMessage,
    npcType,
    npcReaction,
    npcDialogCycle,
    scoreGainFlash,
    setUserInput,
    startGame,
    startNextRound,
    restartGame,
    judgeAnswer
  } = useMirrorTypingGame();

  useEffect(() => {
    if (!isIntro) return;
    setIntroCountdown(5);
    const timer = window.setInterval(() => {
      setIntroCountdown((prev) => {
        if (prev <= 1) {
          startGame();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isIntro, startGame]);

  useEffect(() => {
    if (gamePhase !== "round-clear") return;
    setRoundCountdown(3);
    const timer = window.setInterval(() => {
      setRoundCountdown((prev) => {
        if (prev <= 1) {
          startNextRound();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [gamePhase, startNextRound]);

  if (isIntro) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-[1320px] items-center px-4 py-8">
        <IntroTutorialOverlay countdown={introCountdown} />
      </main>
    );
  }

  if (gamePhase === "result") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-[1320px] items-center px-4 py-8">
        <ResultScreen score={score} onRestart={restartGame} />
      </main>
    );
  }

  if (gamePhase === "round-clear") {
    return (
      <main className="mx-auto min-h-screen w-full max-w-[1320px] px-4 py-6">
        <section className="mx-auto flex w-full max-w-[1180px] flex-col gap-2">
          <GameHud
            currentRound={currentRound}
            score={score}
            currentQuestionIndex={currentQuestionIndex}
            totalQuestions={totalQuestions}
            feedbackState={feedbackState}
            timeLeftRatio={timeLeftRatio}
            scoreGainFlash={scoreGainFlash}
          />
        </section>
        <NPCContainer
          visible={isNPCVisible && npcType === "round"}
          mode="main"
          title="집사 베르나르"
          message={`${npcMessage}\n\n${roundCountdown}초 후 다음 라운드가 시작됩니다.`}
        />
      </main>
    );
  }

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
              score={score}
              currentQuestionIndex={currentQuestionIndex}
              totalQuestions={totalQuestions}
              feedbackState={feedbackState}
              timeLeftRatio={timeLeftRatio}
              scoreGainFlash={scoreGainFlash}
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
          />
          <InputPanel
            userInput={userInput}
            remainQuestions={remainQuestions}
            feedbackState={feedbackState}
            inputMatchState={inputMatchState}
            onChange={setUserInput}
            onSubmit={() => judgeAnswer(userInput)}
          />
        </section>
      </section>
    </main>
  );
}

export default App;

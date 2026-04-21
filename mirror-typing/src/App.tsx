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
    totalQuestions,
    remainQuestions,
    isIntro,
    isNPCVisible,
    npcMessage,
    npcType,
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
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter") return;
      if (isIntro) {
        startGame();
        return;
      }
      if (gamePhase === "round-clear") {
        startNextRound();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [gamePhase, isIntro, startGame, startNextRound]);

  if (isIntro) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-[1080px] items-center px-4 py-8">
        <IntroTutorialOverlay countdown={introCountdown} onStartNow={startGame} />
      </main>
    );
  }

  if (gamePhase === "result") {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-[1080px] items-center px-4 py-8">
        <ResultScreen score={score} onRestart={restartGame} />
      </main>
    );
  }

  if (gamePhase === "round-clear") {
    return (
      <main className="mx-auto min-h-screen w-full max-w-[1080px] px-4 py-6">
        <section className="mx-auto flex w-full max-w-[920px] flex-col gap-2">
          <GameHud
            currentRound={currentRound}
            score={score}
            currentQuestionIndex={currentQuestionIndex}
            totalQuestions={totalQuestions}
            feedbackState={feedbackState}
          />
        </section>
        <NPCContainer
          visible={isNPCVisible && npcType === "round"}
          mode="main"
          title="집사 베르나르"
          message={npcMessage}
          buttonLabel="Round 2 시작 (Enter)"
          onConfirm={startNextRound}
        />
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-[1080px] px-4 py-5">
      <section className="mx-auto flex w-full max-w-[920px] flex-col gap-2">
        <GameHud
          currentRound={currentRound}
          score={score}
          currentQuestionIndex={currentQuestionIndex}
          totalQuestions={totalQuestions}
          feedbackState={feedbackState}
        />

        <section className="game-stage">
          <MirrorBoard currentRound={currentRound} word={currentWord} pattern={currentPattern} wordPosition={wordPosition} />
          <InputPanel
            userInput={userInput}
            remainQuestions={remainQuestions}
            onChange={setUserInput}
            onSubmit={() => judgeAnswer(userInput)}
          />
        </section>
      </section>

      <NPCContainer visible={isNPCVisible && npcType === "hint"} mode="hint" message={npcMessage} />
    </main>
  );
}

export default App;

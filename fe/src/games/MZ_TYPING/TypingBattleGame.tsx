import { useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import type { Client } from "@stomp/stompjs";
import { useMzTypingSocket } from "./socket/useMzTypingSocket";
import { WaitingScreen } from "./components/WaitingScreen";
import { GameScreen } from "./components/GameScreen";
import { RoundResultScreen } from "./components/RoundResultScreen";
import { FinalScreen } from "./components/FinalScreen";
import type { TypingEndEntry, TypingResultPayload } from "./socket/types";

type GamePhase = "waiting" | "playing" | "roundResult" | "gameOver";

interface TypingBattleGameProps {
  nickname: string;
  roomId: string;
  socket: Client;
  onEnd: (score: number) => void;
}

export function TypingBattleGame({
  nickname,
  roomId,
  socket,
  onEnd,
}: TypingBattleGameProps) {
  const {
    connected,
    currentRound,
    roundLeaderboard,
    personalResult,
    totalScore,
    isGameOver,
    submitTyping,
  } = useMzTypingSocket({ socket, roomId, onEnd });

  const [phase, setPhase] = useState<GamePhase>("waiting");
  const [snapshotLeaderboard, setSnapshotLeaderboard] = useState<TypingEndEntry[]>([]);
  const [snapshotResult, setSnapshotResult] = useState<TypingResultPayload | null>(null);
  const [snapshotRound, setSnapshotRound] = useState(0);
  const [snapshotTotalRounds, setSnapshotTotalRounds] = useState(0);
  const [snapshotSentenceLength, setSnapshotSentenceLength] = useState(0);

  useEffect(() => {
    if (currentRound) {
      setPhase("playing");
    }
  }, [currentRound]);

  useEffect(() => {
    if (roundLeaderboard && personalResult) {
      setSnapshotLeaderboard(roundLeaderboard);
      setSnapshotResult(personalResult);
      setSnapshotRound(currentRound?.roundNumber ?? 0);
      setSnapshotTotalRounds(currentRound?.totalRounds ?? 0);
      setSnapshotSentenceLength(currentRound?.sentence.length ?? 0);
      setPhase("roundResult");
    }
  }, [roundLeaderboard, personalResult, currentRound]);

  useEffect(() => {
    if (isGameOver) {
      setPhase("gameOver");
    }
  }, [isGameOver]);

  return (
    <div className="h-full w-full bg-background text-foreground overflow-hidden font-sans">
      <AnimatePresence mode="wait">
        {phase === "waiting" && (
          <WaitingScreen
            key="waiting"
            connected={connected}
            nickname={nickname}
          />
        )}

        {phase === "playing" && currentRound && (
          <GameScreen
            key={`playing-${currentRound.roundNumber}`}
            roundData={currentRound}
            onSubmit={submitTyping}
          />
        )}

        {phase === "roundResult" && (
          <RoundResultScreen
            key={`result-${snapshotRound}`}
            nickname={nickname}
            personalResult={snapshotResult}
            leaderboard={snapshotLeaderboard}
            roundNumber={snapshotRound}
            totalRounds={snapshotTotalRounds}
            sentenceLength={snapshotSentenceLength}
          />
        )}

        {phase === "gameOver" && (
          <FinalScreen
            key="gameOver"
            totalScore={totalScore}
            nickname={nickname}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

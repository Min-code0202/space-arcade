import { useCallback, useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import type { Client } from "@stomp/stompjs";
import { useScheduledFlowStart } from "../../lib/minigameSync";
import { useMzTypingSocket } from "./socket/useMzTypingSocket";
import { WaitingScreen } from "./components/WaitingScreen";
import { GameScreen } from "./components/GameScreen";
import { RoundResultScreen } from "./components/RoundResultScreen";
import { FinalScreen } from "./components/FinalScreen";
import { WaitingForSync } from "./components/WaitingForSync";
import type {
  TypingEndEntry,
  TypingResultPayload,
  TypingSubmitPayload,
} from "./socket/types";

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

  // DASH_DASH와 동일: scheduledStartAt까지 대기 후 입력 화면 (동시 시작).
  const flowStarted = useScheduledFlowStart(currentRound);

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
      setSnapshotSentenceLength(
        (currentRound?.words ?? []).join(" ").length,
      );
      setPhase("roundResult");
    }
  }, [roundLeaderboard, personalResult, currentRound]);

  useEffect(() => {
    if (isGameOver) {
      setPhase("gameOver");
    }
  }, [isGameOver]);

  const onGameSubmit = useCallback(
    (payload: TypingSubmitPayload) => {
      if (!currentRound) return;
      submitTyping(payload);
      setSnapshotResult({
        roundNumber: currentRound.roundNumber,
        accuracy: payload.accuracy,
        elapsedMs: payload.elapsedMs,
        score: payload.score,
        combo: payload.combo,
      });
      setSnapshotLeaderboard([]);
      setSnapshotRound(currentRound.roundNumber);
      setSnapshotTotalRounds(currentRound.totalRounds);
      setSnapshotSentenceLength(currentRound.words.join(" ").length);
      setPhase("roundResult");
    },
    [currentRound, submitTyping],
  );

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

        {phase === "playing" && currentRound && !flowStarted && (
          <WaitingForSync key={`waiting-${currentRound.roundNumber}`} />
        )}

        {phase === "playing" && currentRound && flowStarted && (
          <GameScreen
            key={`playing-${currentRound.roundNumber}`}
            roundData={currentRound}
            onSubmit={onGameSubmit}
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

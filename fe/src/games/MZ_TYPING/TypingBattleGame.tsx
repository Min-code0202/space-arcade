import { useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import type { Client } from "@stomp/stompjs";
import { useMzTypingSocket } from "./socket/useMzTypingSocket";
import { WaitingScreen } from "./components/WaitingScreen";
import { GameScreen } from "./components/GameScreen";
import { RoundResultScreen } from "./components/RoundResultScreen";
import { FinalScreen } from "./components/FinalScreen";
import WaitingForOthers from "../../components/WaitingForOthers";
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

  // 라운드별 scheduledStartAt 도달 전 대기 — 모든 클라이언트 동시 라운드 시작 보장.
  // BE가 timer.serverStartedAt(ISO)를 라운드 시작 절대시각으로 보냄.
  const [flowStarted, setFlowStarted] = useState(false);
  useEffect(() => {
    if (!currentRound) {
      setFlowStarted(false);
      return;
    }
    const startAt = Date.parse(currentRound.timer.serverStartedAt);
    const remaining = startAt - Date.now();
    if (remaining <= 0) {
      setFlowStarted(true);
      return;
    }
    setFlowStarted(false);
    const t = window.setTimeout(() => setFlowStarted(true), remaining);
    return () => window.clearTimeout(t);
  }, [currentRound?.roundNumber, currentRound?.timer.serverStartedAt]);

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

        {phase === "playing" && currentRound && !flowStarted && (
          <WaitingForOthers key={`waiting-${currentRound.roundNumber}`} />
        )}

        {phase === "playing" && currentRound && flowStarted && (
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

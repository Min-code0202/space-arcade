import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import type { Client } from "@stomp/stompjs";
import { useScheduledFlowStart } from "../../lib/minigameSync";
import { useMzTypingSocket } from "./socket/useMzTypingSocket";
import { WaitingScreen } from "./components/WaitingScreen";
import { GameScreen } from "./components/GameScreen";
import { RoundResultScreen } from "./components/RoundResultScreen";
import { FinalScreen } from "./components/FinalScreen";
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
    endedRoundSentenceLength,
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

  /** 결과 화면에 대응하는 라운드 번호(다음 START가 먼저 와도 personalResult.roundNumber 사용). */
  const lastShownResultRoundRef = useRef(0);

  // DASH_DASH와 동일: scheduledStartAt까지 대기 후 입력 화면 (동시 시작).
  const flowStarted = useScheduledFlowStart(currentRound);

  useEffect(() => {
    if (!currentRound) return;
    if (phase === "roundResult") return;
    setPhase("playing");
  }, [currentRound, phase]);

  useEffect(() => {
    if (roundLeaderboard && personalResult) {
      setSnapshotLeaderboard(roundLeaderboard);
      setSnapshotResult(personalResult);
      setSnapshotRound(personalResult.roundNumber);
      setSnapshotTotalRounds(currentRound?.totalRounds ?? 0);
      setSnapshotSentenceLength(endedRoundSentenceLength);
      lastShownResultRoundRef.current = personalResult.roundNumber;
      setPhase("roundResult");
    }
  }, [
    roundLeaderboard,
    personalResult,
    currentRound?.totalRounds,
    endedRoundSentenceLength,
  ]);

  /** 라운드 결과 확인 후, 다음 라운드 scheduledStartAt 이후에만 플레이 화면으로 전환 */
  useEffect(() => {
    if (phase !== "roundResult") return;
    if (!flowStarted || !currentRound) return;
    if (currentRound.roundNumber <= lastShownResultRoundRef.current) return;
    setPhase("playing");
  }, [phase, flowStarted, currentRound]);

  useEffect(() => {
    if (isGameOver) {
      setPhase("gameOver");
    }
  }, [isGameOver]);

  /** 제출만 전송. 라운드 종료·결과 화면 전환은 서버 TYPING_END + TYPING_RESULT 수신 시점에 맞춘다(전원 동시). */
  const onGameSubmit = useCallback(
    (payload: TypingSubmitPayload) => {
      submitTyping(payload);
    },
    [submitTyping],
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

        {phase === "playing" && currentRound && (
          <GameScreen
            key={`playing-${currentRound.roundNumber}`}
            roundData={currentRound}
            onSubmit={onGameSubmit}
            skipIntro={currentRound.roundNumber > 1}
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

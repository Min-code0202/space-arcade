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
const FINAL_RESULT_HOLD_MS = 2200;
const ROUND_RESULT_ENTER_DELAY_MS = 1100;
const FINAL_RESULT_WAIT_MAX_MS = 1800;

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
    typingEndStamp,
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
  const [pendingGameOver, setPendingGameOver] = useState(false);

  /** 결과 화면에 대응하는 라운드 번호(다음 START가 먼저 와도 personalResult.roundNumber 사용). */
  const lastShownResultRoundRef = useRef(0);
  const roundResultEnterTimerRef = useRef<number | null>(null);
  const gameOverRequestedAtRef = useRef<number | null>(null);

  // DASH_DASH와 동일: scheduledStartAt까지 대기 후 입력 화면 (동시 시작).
  const flowStarted = useScheduledFlowStart(currentRound);

  useEffect(() => {
    if (!currentRound) return;
    if (phase === "roundResult" || phase === "gameOver") return;
    setPhase("playing");
  }, [currentRound, phase]);

  /**
   * BE는 라운드 종료 시 TYPING_END(리더보드)만 브로드캐스트하고, TYPING_RESULT는 제출 시에만 온다.
   * END만으로도 랭킹 화면으로 전환하고, 같은 라운드의 RESULT가 나중에 오면 개인 카드만 채운다.
   */
  useEffect(() => {
    if (typingEndStamp === null || roundLeaderboard === null) return;
    const list = Array.isArray(roundLeaderboard) ? roundLeaderboard : [];
    const matchPersonal =
      personalResult &&
      personalResult.roundNumber === typingEndStamp.roundNumber
        ? personalResult
        : null;

    setSnapshotLeaderboard(list);
    setSnapshotResult(matchPersonal);
    setSnapshotRound(typingEndStamp.roundNumber);
    setSnapshotTotalRounds(currentRound?.totalRounds ?? 0);
    setSnapshotSentenceLength(endedRoundSentenceLength);
    lastShownResultRoundRef.current = typingEndStamp.roundNumber;

    if (roundResultEnterTimerRef.current !== null) {
      window.clearTimeout(roundResultEnterTimerRef.current);
    }
    roundResultEnterTimerRef.current = window.setTimeout(() => {
      setPhase((p) => {
        if (p === "playing" || p === "waiting") return "roundResult";
        return p;
      });
      roundResultEnterTimerRef.current = null;
    }, ROUND_RESULT_ENTER_DELAY_MS);

    return () => {
      if (roundResultEnterTimerRef.current !== null) {
        window.clearTimeout(roundResultEnterTimerRef.current);
        roundResultEnterTimerRef.current = null;
      }
    };
  }, [
    typingEndStamp,
    roundLeaderboard,
    personalResult,
    currentRound?.totalRounds,
    endedRoundSentenceLength,
  ]);

  useEffect(
    () => () => {
      if (roundResultEnterTimerRef.current !== null) {
        window.clearTimeout(roundResultEnterTimerRef.current);
        roundResultEnterTimerRef.current = null;
      }
    },
    [],
  );

  /** 라운드 결과 확인 후, 다음 라운드 scheduledStartAt 이후에만 플레이 화면으로 전환 */
  useEffect(() => {
    if (phase !== "roundResult") return;
    if (!flowStarted || !currentRound) return;
    if (currentRound.roundNumber <= lastShownResultRoundRef.current) return;
    setPhase("playing");
  }, [phase, flowStarted, currentRound]);

  useEffect(() => {
    if (!isGameOver) return;
    if (gameOverRequestedAtRef.current === null) {
      gameOverRequestedAtRef.current = Date.now();
    }
    setPendingGameOver(true);
  }, [isGameOver]);

  useEffect(() => {
    if (!pendingGameOver) return;
    const requestedAt = gameOverRequestedAtRef.current ?? Date.now();
    const waitedMs = Date.now() - requestedAt;
    const hasRoundSnapshot = snapshotRound > 0 && snapshotTotalRounds > 0;
    // GAME_END가 TYPING_END보다 먼저 오면 잠깐 대기해서 라운드 결과를 우선 노출한다.
    if (!hasRoundSnapshot && waitedMs < FINAL_RESULT_WAIT_MAX_MS) {
      return;
    }
    const isFinalRoundResult =
      snapshotRound > 0 && snapshotTotalRounds > 0 && snapshotRound >= snapshotTotalRounds;

    // 마지막 라운드는 결과 화면이 실제로 뜬 뒤에만 일정 시간 유지하고 gameOver로 이동.
    if (isFinalRoundResult && phase === "roundResult") {
      const id = window.setTimeout(() => {
        setPhase("gameOver");
        setPendingGameOver(false);
        gameOverRequestedAtRef.current = null;
      }, FINAL_RESULT_HOLD_MS);
      return () => window.clearTimeout(id);
    }

    // 최종 라운드 결과 화면 진입 대기 중이면 여기서 즉시 넘기지 않는다.
    if (isFinalRoundResult && (phase === "playing" || phase === "waiting")) {
      return;
    }

    setPhase("gameOver");
    setPendingGameOver(false);
    gameOverRequestedAtRef.current = null;
  }, [pendingGameOver, phase, snapshotRound, snapshotTotalRounds]);

  /** 제출만 전송. 라운드 종료·결과 화면 전환은 서버 TYPING_END + TYPING_RESULT 수신 시점에 맞춘다(전원 동시). */
  const onGameSubmit = useCallback(
    (payload: TypingSubmitPayload) => {
      submitTyping(payload);
    },
    [submitTyping],
  );

  return (
    <div className="h-full w-full bg-background text-foreground overflow-hidden">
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

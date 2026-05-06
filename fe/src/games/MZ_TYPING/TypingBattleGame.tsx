import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Client } from "@stomp/stompjs";
import { useMzTypingSocket } from "./socket/useMzTypingSocket";
import { GameScreen } from "./components/GameScreen";
import { RoundResultScreen } from "./components/RoundResultScreen";
import { FinalScreen } from "./components/FinalScreen";
import type { RankEntry } from "../../types/game";
import type { TypingEndEntry, TypingSubmitPayload } from "./socket/types";

type GamePhase = "waiting" | "playing" | "roundResult" | "gameOver";
/** 마지막 라운드 라운드 랭킹 → 최종 화면 전 유지 시간(enteredAt 차감 없이 전 구간 보장) */
const FINAL_RESULT_HOLD_MS = 3200;
/** 비마지막 라운드: TYPING_END 직후 거의 바로 roundResult */
const ROUND_RESULT_ENTER_DELAY_MS = 0;
/** 라운드 랭킹을 최소 이 시간은 보여 준 뒤에만 다음 라운드 플레이 화면으로 (BE가 START를 빨리 보내도) */
const MIN_ROUND_RESULT_DWELL_MS = 3000;
const FINAL_RESULT_WAIT_MAX_MS = 1800;
/** 마지막 라운드 TYPING_END보다 GAME_END가 먼저 오면 pendingGameOver가 바로 gameOver로 가며 라운드 결과가 스킵됨 — 그때까지 대기(ms) */
const GAME_END_BEFORE_FINAL_TYPING_END_MAX_WAIT_MS = 12_000;

interface TypingBattleGameProps {
  nickname: string;
  roomId: string;
  socket: Client;
  onEnd: (score: number, finalRanking?: RankEntry[]) => void;
}

export function TypingBattleGame({
  nickname,
  roomId,
  socket,
  onEnd: _onEnd,
}: TypingBattleGameProps) {
  const {
    connected,
    currentRound,
    roundLeaderboard,
    endedRoundTargetCharCount,
    typingEndStamp,
    roundCloseStamp,
    totalScore,
    isGameOver,
    submitTyping,
  } = useMzTypingSocket({ socket, roomId, nickname });

  /** TYPING_END effect에서 갱신 — 라운드 N 플레이 중엔 typingEndStamp가 여전히 N-1일 수 있음 */
  const lastEndedRoundFromServerRef = useRef(0);

  const [phase, setPhase] = useState<GamePhase>("waiting");
  const [snapshotLeaderboard, setSnapshotLeaderboard] = useState<TypingEndEntry[]>([]);
  const [snapshotRound, setSnapshotRound] = useState(0);
  const [snapshotTotalRounds, setSnapshotTotalRounds] = useState(0);
  const [snapshotTargetCharCount, setSnapshotTargetCharCount] = useState(0);
  const [pendingGameOver, setPendingGameOver] = useState(false);

  /** 결과 화면에 대응하는 라운드 번호(TYPING_END 기준). */
  const lastShownResultRoundRef = useRef(0);
  /** currentRound가 잠깐 없을 때도 pendingGameOver에서 totalRounds가 0으로 떨어지지 않게 */
  const stableTotalRoundsRef = useRef(0);
  const roundResultEnterTimerRef = useRef<number | null>(null);
  const gameOverRequestedAtRef = useRef<number | null>(null);
  const endMinigameSentRef = useRef(false);
  /** 라운드 랭킹(roundResult) 진입 시각 — 다음 라운드 전 최소 체류(MIN_ROUND_RESULT_DWELL_MS) */
  const roundResultEnteredAtRef = useRef<number | null>(null);

  /** GamePage.handleGameEnd 대신 MZ 모듈에서만 END_MINIGAME 발행(셸 phase 변경 없음). */
  useEffect(() => {
    if (phase !== "gameOver") return;
    if (!roomId || !socket.connected) return;
    if (endMinigameSentRef.current) return;
    endMinigameSentRef.current = true;
    try {
      socket.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({
          eventType: "END_MINIGAME",
          payload: { score: Math.round(totalScore) },
        }),
      });
    } catch {
      endMinigameSentRef.current = false;
    }
  }, [phase, roomId, socket, totalScore]);

  useEffect(() => {
    const tr = currentRound?.totalRounds;
    if (typeof tr === "number" && tr > 0) {
      stableTotalRoundsRef.current = tr;
    }
  }, [currentRound?.totalRounds]);

  /**
   * 새 라운드 TYPING_START 이후 playing. 아래 TYPING_END layout보다 위에서 먼저 실행되며,
   * setPhase는 함수형으로 해서 나중에 실행되는 TYPING_END의 roundResult를 직접 setPhase("playing")으로 덮어쓰지 않게 한다.
   */
  useLayoutEffect(() => {
    if (!currentRound) return;
    if (phase === "roundResult" || phase === "gameOver") return;
    setPhase((p) =>
      p === "roundResult" || p === "gameOver" ? p : "playing",
    );
  }, [currentRound, phase]);

  /**
   * BE는 라운드 종료 시 TYPING_END(리더보드)만 브로드캐스트한다.
   * END 수신으로 랭킹 화면으로 전환한다(TYPING_RESULT는 UI에 사용하지 않음).
   * 마지막 라운드만 지연 없이 바로 roundResult로 넘긴다.
   *
   * useLayoutEffect + tick 기반 deps: 페인트 전에 phase 전환, 의존성 재실행으로 타이머/전환이 깨지지 않게 함.
   */
  useLayoutEffect(() => {
    if (typingEndStamp === null || roundLeaderboard === null) return;
    const list = Array.isArray(roundLeaderboard) ? roundLeaderboard : [];

    setSnapshotLeaderboard(list);
    setSnapshotRound(typingEndStamp.roundNumber);
    setSnapshotTotalRounds((prev) => currentRound?.totalRounds ?? prev);
    setSnapshotTargetCharCount(endedRoundTargetCharCount);
    lastShownResultRoundRef.current = typingEndStamp.roundNumber;
    lastEndedRoundFromServerRef.current = typingEndStamp.roundNumber;

    if (roundResultEnterTimerRef.current !== null) {
      window.clearTimeout(roundResultEnterTimerRef.current);
      roundResultEnterTimerRef.current = null;
    }

    const totalRoundsForEnd =
      currentRound?.totalRounds ?? stableTotalRoundsRef.current ?? 0;
    const isFinalTypingEnd =
      totalRoundsForEnd > 0 &&
      typingEndStamp.roundNumber >= totalRoundsForEnd;

    const goRoundResult = () => {
      roundResultEnteredAtRef.current = Date.now();
      setPhase((p) => {
        if (p === "playing" || p === "waiting") return "roundResult";
        return p;
      });
    };

    if (isFinalTypingEnd) {
      goRoundResult();
    } else {
      roundResultEnterTimerRef.current = window.setTimeout(() => {
        goRoundResult();
        roundResultEnterTimerRef.current = null;
      }, ROUND_RESULT_ENTER_DELAY_MS);
    }

    return () => {
      if (roundResultEnterTimerRef.current !== null) {
        window.clearTimeout(roundResultEnterTimerRef.current);
        roundResultEnterTimerRef.current = null;
      }
    };
  }, [typingEndStamp?.tick, typingEndStamp?.roundNumber, roundLeaderboard]);

  useEffect(
    () => () => {
      if (roundResultEnterTimerRef.current !== null) {
        window.clearTimeout(roundResultEnterTimerRef.current);
        roundResultEnterTimerRef.current = null;
      }
    },
    [],
  );

  /**
   * 라운드 결과 확인 후 다음 라운드 START가 오면 플레이로 — 랭킹은 최소 MIN_ROUND_RESULT_DWELL_MS.
   * 다음 라운드 scheduledStartAt 전에 flowStarted가 false인 동안 타이머를 걸지 않으면,
   * flowStarted가 true가 되는 순간 경과 시간만큼 차감되어 waitMs≈0이 되어 랭킹이 깜빡임처럼 보일 수 있음.
   */
  useEffect(() => {
    if (phase !== "roundResult") return;
    if (!currentRound) return;
    if (currentRound.roundNumber <= lastShownResultRoundRef.current) return;

    const enteredAt = roundResultEnteredAtRef.current;
    if (enteredAt == null) return;

    const waitMs = Math.max(
      0,
      MIN_ROUND_RESULT_DWELL_MS - (Date.now() - enteredAt),
    );

    const id = window.setTimeout(() => {
      setPhase("playing");
    }, waitMs);

    return () => window.clearTimeout(id);
  }, [phase, currentRound]);

  useEffect(() => {
    if (!isGameOver) return;
    if (gameOverRequestedAtRef.current === null) {
      gameOverRequestedAtRef.current = Date.now();
    }
    setPendingGameOver(true);
  }, [isGameOver]);

  /** 마지막 라운드: 랭킹 진입 후 고정 FINAL_RESULT_HOLD_MS 동안 유지 후 최종 화면.
   * (enteredAt 기준 잔여 시간은 이펙트 지연 시 0에 가까워져 플래시처럼 보이므로 쓰지 않음) */
  useEffect(() => {
    if (!pendingGameOver) return;
    if (phase !== "roundResult") return;

    const totalRounds = stableTotalRoundsRef.current;
    const endedRound = lastEndedRoundFromServerRef.current;
    if (totalRounds <= 0 || endedRound < totalRounds) return;

    const id = window.setTimeout(() => {
      setPhase("gameOver");
      setPendingGameOver(false);
      gameOverRequestedAtRef.current = null;
    }, FINAL_RESULT_HOLD_MS);

    return () => window.clearTimeout(id);
  }, [pendingGameOver, phase, typingEndStamp?.tick]);

  useEffect(() => {
    if (!pendingGameOver) return;
    const requestedAt = gameOverRequestedAtRef.current ?? Date.now();
    const waitedMs = Date.now() - requestedAt;
    const totalRounds =
      currentRound?.totalRounds ??
      snapshotTotalRounds ??
      stableTotalRoundsRef.current ??
      0;
    /** snapshot은 같은 틱에서 아직 1일 수 있음; typingEndStamp·직전 TYPING_END ref와 max */
    const endedRound = Math.max(
      snapshotRound,
      typingEndStamp?.roundNumber ?? 0,
      lastEndedRoundFromServerRef.current,
    );
    const hasRoundSnapshot =
      endedRound > 0 && totalRounds > 0 && roundLeaderboard != null;
    // GAME_END가 TYPING_END보다 먼저 오면 잠깐 대기해서 라운드 결과를 우선 노출한다.
    if (!hasRoundSnapshot && waitedMs < FINAL_RESULT_WAIT_MAX_MS) {
      return;
    }
    const isFinalRoundResult =
      totalRounds > 0 && endedRound > 0 && endedRound >= totalRounds;

    // 마지막 라운드 랭킹은 위 전용 이펙트에서 FINAL_RESULT_HOLD_MS 후 gameOver
    if (isFinalRoundResult && phase === "roundResult") {
      return;
    }

    // 최종 라운드 결과 화면 진입 대기 중이면 여기서 즉시 넘기지 않는다.
    if (isFinalRoundResult && (phase === "playing" || phase === "waiting")) {
      return;
    }

    // 마지막 라운드 플레이 중인데 해당 라운드 TYPING_END가 아직 반영되지 않았으면 GAME_END만으로 gameOver 하지 않음
    if (
      waitedMs < FINAL_RESULT_WAIT_MAX_MS &&
      phase === "playing" &&
      totalRounds > 0 &&
      currentRound != null &&
      currentRound.roundNumber === totalRounds &&
      endedRound < totalRounds
    ) {
      return;
    }

    /*
     * GAME_END가 마지막 라운드 TYPING_END보다 먼저 오면 endedRound가 아직 totalRounds-1 인 채로
     * 아래 setPhase("gameOver")가 실행되어 roundResult 진입(비마지막은 ROUND_RESULT_ENTER_DELAY_MS)과 레이스한다.
     * 최종 라운드 리더보드가 반영될 때까지 gameOver로 넘기지 않는다.
     */
    if (
      totalRounds > 0 &&
      endedRound < totalRounds &&
      waitedMs < GAME_END_BEFORE_FINAL_TYPING_END_MAX_WAIT_MS
    ) {
      return;
    }

    /*
     * snapshot/totalRounds가 잠깐 0이어도 stableTotalRoundsRef는 유지됨.
     * 마지막 라운드 TYPING_END 직후에는 endedRound >= 총 라운드인데 아직 phase가 playing이면 gameOver로 가면 안 됨.
     */
    const stableTr = stableTotalRoundsRef.current;
    if (
      stableTr > 0 &&
      endedRound >= stableTr &&
      phase !== "roundResult" &&
      phase !== "gameOver" &&
      waitedMs < GAME_END_BEFORE_FINAL_TYPING_END_MAX_WAIT_MS
    ) {
      return;
    }

    setPhase("gameOver");
    setPendingGameOver(false);
    gameOverRequestedAtRef.current = null;
  }, [
    pendingGameOver,
    phase,
    snapshotRound,
    snapshotTotalRounds,
    currentRound?.totalRounds,
    currentRound?.roundNumber,
    typingEndStamp?.roundNumber,
    roundLeaderboard,
  ]);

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
          <div
            key="waiting"
            className="flex h-full w-full items-center justify-center px-4 text-center text-sm text-muted-foreground"
          >
            {!connected ? "서버에 연결 중…" : "라운드 시작 대기 중…"}
          </div>
        )}

        {phase === "playing" && currentRound && (
          <motion.div
            key={`playing-${currentRound.roundNumber}`}
            className="h-full w-full"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.06, ease: "easeOut" }}
          >
            <GameScreen
              roundData={currentRound}
              onSubmit={onGameSubmit}
              skipIntro={currentRound.roundNumber > 1}
              roundCloseStamp={roundCloseStamp}
            />
          </motion.div>
        )}

        {phase === "roundResult" && (
          <RoundResultScreen
            key={`result-${snapshotRound}`}
            nickname={nickname}
            leaderboard={snapshotLeaderboard}
            roundNumber={snapshotRound}
            totalRounds={snapshotTotalRounds}
            targetCharCount={snapshotTargetCharCount}
            roomCumulativeScore={totalScore}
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

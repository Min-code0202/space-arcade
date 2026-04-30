import { useCallback, useEffect, useRef, useState } from "react";
import type { Client, IMessage } from "@stomp/stompjs";

import { useMinigameSync } from "../../../lib/minigameSync";
import type {
  SocketErrorPayload,
  TypingEndPayload,
  TypingResultPayload,
  TypingStartPayload,
  TypingSubmitPayload,
} from "./types";

const ERROR_QUEUE = "/user/queue/errors";

/** BE TypingStartResponse → 클라이언트 페이로드 (필수 필드 누락 시 null). */
function normalizeMzTypingStart(raw: unknown): TypingStartPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const matchId = typeof o.matchId === "string" ? o.matchId : null;
  const serverNow = typeof o.serverNow === "number" ? o.serverNow : null;
  const scheduledStartAt =
    typeof o.scheduledStartAt === "number" ? o.scheduledStartAt : null;
  const durationSeconds =
    typeof o.durationSeconds === "number" ? o.durationSeconds : null;
  const roundNumber = typeof o.roundNumber === "number" ? o.roundNumber : null;
  const totalRounds = typeof o.totalRounds === "number" ? o.totalRounds : null;
  const words = Array.isArray(o.words)
    ? o.words.filter((w): w is string => typeof w === "string")
    : null;
  if (
    matchId === null ||
    serverNow === null ||
    scheduledStartAt === null ||
    durationSeconds === null ||
    roundNumber === null ||
    totalRounds === null ||
    words === null ||
    words.length === 0
  ) {
    return null;
  }
  return {
    matchId,
    serverNow,
    scheduledStartAt,
    durationSeconds,
    roundNumber,
    totalRounds,
    words,
  };
}

export interface UseMzTypingSocketOptions {
  socket: Client;
  roomId: string;
  onEnd?: (score: number) => void;
}

export interface UseMzTypingSocketResult {
  connected: boolean;
  currentRound: TypingStartPayload | null;
  roundLeaderboard: TypingEndPayload | null;
  personalResult: TypingResultPayload | null;
  totalScore: number;
  isGameOver: boolean;
  lastError: SocketErrorPayload | null;
  submitTyping: (payload: TypingSubmitPayload) => void;
}

export function useMzTypingSocket({
  socket,
  roomId,
  onEnd,
}: UseMzTypingSocketOptions): UseMzTypingSocketResult {
  const [connected, setConnected] = useState(socket.connected);
  const [roundLeaderboard, setRoundLeaderboard] =
    useState<TypingEndPayload | null>(null);
  const [personalResult, setPersonalResult] =
    useState<TypingResultPayload | null>(null);
  const [totalScore, setTotalScore] = useState(0);
  const [isGameOver, setIsGameOver] = useState(false);
  const [lastError, setLastError] = useState<SocketErrorPayload | null>(null);

  const submittedRef = useRef(false);
  const totalScoreRef = useRef(0);
  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

  const currentRound = useMinigameSync<TypingStartPayload>(
    {
      startEvent: "TYPING_START",
      // BE에 READY 핸들러 없음 — publish 안 함 (skipReadyPublish).
      readyEvent: "MZ_TYPING_READY",
      socket,
      roomId,
      normalize: normalizeMzTypingStart,
      skipReadyPublish: true,
      extraEvents: {
        TYPING_END: (payload) =>
          setRoundLeaderboard(payload as TypingEndPayload),
        TYPING_RESULT: (payload) => {
          const result = payload as TypingResultPayload;
          totalScoreRef.current += result.score;
          setTotalScore((prev) => prev + result.score);
          setPersonalResult(result);
        },
        GAME_END: () => {
          onEndRef.current?.(totalScoreRef.current);
          setIsGameOver(true);
        },
      },
    },
  );

  // 새 라운드 START마다 라운드 결과 버퍼·제출 플래그 초기화
  useEffect(() => {
    if (!currentRound) return;
    setRoundLeaderboard(null);
    setPersonalResult(null);
    submittedRef.current = false;
  }, [currentRound?.matchId, currentRound?.roundNumber]);

  useEffect(() => {
    setConnected(socket.connected);
  }, [socket]);

  useEffect(() => {
    if (!socket || !roomId) return;

    const handleError = (message: IMessage) => {
      try {
        const parsed = JSON.parse(message.body) as unknown;
        if (parsed && typeof parsed === "object") {
          const err = parsed as {
            payload?: SocketErrorPayload;
            message?: string;
          };
          setLastError(err.payload ?? { message: err.message ?? "unknown error" });
        }
      } catch {
        setLastError({ message: "unknown error" });
      }
    };

    const subError = socket.subscribe(ERROR_QUEUE, handleError);

    return () => {
      subError.unsubscribe();
    };
  }, [socket, roomId]);

  const submitTyping = useCallback(
    (payload: TypingSubmitPayload) => {
      if (submittedRef.current) return;
      if (!socket.connected) return;
      submittedRef.current = true;
      socket.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({
          eventType: "TYPING_SUBMIT",
          payload,
        }),
      });
    },
    [socket, roomId],
  );

  return {
    connected,
    currentRound,
    roundLeaderboard,
    personalResult,
    totalScore,
    isGameOver,
    lastError,
    submitTyping,
  };
}

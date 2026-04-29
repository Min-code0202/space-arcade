import { useCallback, useEffect, useRef, useState } from "react";
import type { Client, IMessage } from "@stomp/stompjs";

import { useRoomStore } from "../../../store/roomStore";
import type {
  RoomEventType,
  SocketErrorPayload,
  StompResponse,
  TypingEndPayload,
  TypingResultPayload,
  TypingStartPayload,
  TypingSubmitPayload,
} from "./types";

function roomTopic(roomId: string) {
  return `/topic/room/${roomId}`;
}

const PRIVATE_QUEUE = "/user/queue/private";
const ERROR_QUEUE = "/user/queue/errors";

function parseResponse<T = unknown>(body: string): StompResponse<T> | null {
  try {
    const parsed = JSON.parse(body) as unknown;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof (parsed as { eventType?: unknown }).eventType !== "string"
    ) {
      return null;
    }
    return parsed as StompResponse<T>;
  } catch {
    return null;
  }
}

export interface UseMzTypingSocketOptions {
  /** GamePage에서 주입받는 공유 STOMP 클라이언트 */
  socket: Client;
  roomId: string;
  /** GAME_END 수신 시 즉시 호출 (state 업데이트 전 동기 호출로 unmount 경쟁 방지) */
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
  const [currentRound, setCurrentRound] = useState<TypingStartPayload | null>(null);
  const [roundLeaderboard, setRoundLeaderboard] = useState<TypingEndPayload | null>(null);
  const [personalResult, setPersonalResult] = useState<TypingResultPayload | null>(null);
  const [totalScore, setTotalScore] = useState(0);
  const [isGameOver, setIsGameOver] = useState(false);
  const [lastError, setLastError] = useState<SocketErrorPayload | null>(null);

  const submittedRef = useRef(false);
  const totalScoreRef = useRef(0);
  const onEndRef = useRef(onEnd);
  useEffect(() => { onEndRef.current = onEnd; }, [onEnd]);

  useEffect(() => {
    setConnected(socket.connected);

    const handleRoomMessage = (message: IMessage) => {
      const response = parseResponse(message.body);
      if (!response) return;

      const eventType = response.eventType as RoomEventType;

      switch (eventType) {
        case "TYPING_START":
          setCurrentRound(response.payload as TypingStartPayload);
          setRoundLeaderboard(null);
          setPersonalResult(null);
          submittedRef.current = false;
          break;
        case "TYPING_END":
          setRoundLeaderboard(response.payload as TypingEndPayload);
          break;
        case "GAME_END":
          // onEnd를 state 업데이트보다 먼저 동기 호출해 unmount 경쟁 방지
          onEndRef.current?.(totalScoreRef.current);
          setIsGameOver(true);
          break;
        default:
          break;
      }
    };

    const handlePrivateMessage = (message: IMessage) => {
      const response = parseResponse(message.body);
      if (!response) return;

      if (response.eventType === "TYPING_RESULT") {
        const result = response.payload as TypingResultPayload;
        totalScoreRef.current += result.score;
        setTotalScore((prev) => prev + result.score);
        setPersonalResult(result);
      }
    };

    const handleError = (message: IMessage) => {
      try {
        const parsed = JSON.parse(message.body) as unknown;
        if (parsed && typeof parsed === "object") {
          const err = parsed as { payload?: SocketErrorPayload; message?: string };
          setLastError(err.payload ?? { message: err.message ?? "unknown error" });
        }
      } catch {
        setLastError({ message: "unknown error" });
      }
    };

    const subRoom = socket.subscribe(roomTopic(roomId), handleRoomMessage);
    const subPrivate = socket.subscribe(PRIVATE_QUEUE, handlePrivateMessage);
    const subError = socket.subscribe(ERROR_QUEUE, handleError);

    // 슬롯+포탈(~5.5s) 동안 broadcast된 TYPING_START가 mount 전에 오면 store 버퍼에만 있음.
    // 전역 consumeGameStart는 삭제까지 하므로 Strict Mode 이중 마운트와 맞지 않음 → 여기서만 peek.
    const bufferedPeek = useRoomStore.getState().bufferedGameStarts[
      "TYPING_START"
    ] as TypingStartPayload | undefined;
    if (bufferedPeek) {
      setCurrentRound(bufferedPeek);
      setRoundLeaderboard(null);
      setPersonalResult(null);
      submittedRef.current = false;
    }

    return () => {
      subRoom.unsubscribe();
      subPrivate.unsubscribe();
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

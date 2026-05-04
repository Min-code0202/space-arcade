import { useCallback, useEffect, useRef, useState } from "react";
import type { Client, IMessage } from "@stomp/stompjs";

import { useMinigameSync } from "../../../lib/minigameSync";
import type { RankEntry } from "../../../types/game";
import { mzRoundTargetCodePointCount } from "../mzRoundCharCount";
import type {
  SocketErrorPayload,
  TypingEndPayload,
  TypingEndEntry,
  TypingResultPayload,
  TypingStartPayload,
  TypingSubmitPayload,
} from "./types";

const ERROR_QUEUE = "/user/queue/errors";

function isTypingEndEntry(raw: unknown): raw is TypingEndEntry {
  if (!raw || typeof raw !== "object") return false;
  const o = raw as Record<string, unknown>;
  return (
    typeof o.nickname === "string" &&
    typeof o.rank === "number" &&
    typeof o.score === "number" &&
    typeof o.elapsedMs === "number" &&
    typeof o.accuracy === "number"
  );
}

function normalizeTypingEndPayload(raw: unknown): TypingEndPayload {
  if (Array.isArray(raw)) {
    return raw.filter(isTypingEndEntry);
  }
  if (!raw || typeof raw !== "object") return [];
  const o = raw as Record<string, unknown>;
  const candidates = [o.leaderboard, o.rankings, o.entries, o.data];
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      return candidate.filter(isTypingEndEntry);
    }
  }
  return [];
}

/** BE RoomTotalScoreResponse[] (GAME_INTERMEDIATE_RANK / GAME_END). */
function parseRoomTotalRankPayload(raw: unknown): RankEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: RankEntry[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const o = row as Record<string, unknown>;
    if (
      typeof o.nickname === "string" &&
      typeof o.rank === "number" &&
      typeof o.score === "number"
    ) {
      out.push({ nickname: o.nickname, rank: o.rank, score: o.score });
    }
  }
  return out;
}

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
  nickname: string;
  /** 누적 방 점수(GAME_END 시 Redis 합산, 순위 환산 반영). */
  onEnd?: (score: number, finalRanking?: RankEntry[]) => void;
}

export interface UseMzTypingSocketResult {
  connected: boolean;
  currentRound: TypingStartPayload | null;
  roundLeaderboard: TypingEndPayload | null;
  personalResult: TypingResultPayload | null;
  /** TYPING_END 직전 라운드의 제시 단어 총 글자 수(공백 없이 이어 침, 타/분 계산용). 다음 START 전까지 유지. */
  endedRoundTargetCharCount: number;
  /**
   * TYPING_END가 올 때마다 갱신( tick 증가 + 해당 라운드 번호 ).
   * RESULT는 제출 시에만 오므로, 결과 화면 전환은 이 신호 + 리더보드로만 해도 된다.
   */
  typingEndStamp: { tick: number; roundNumber: number } | null;
  totalScore: number;
  isGameOver: boolean;
  lastError: SocketErrorPayload | null;
  submitTyping: (payload: TypingSubmitPayload) => void;
}

export function useMzTypingSocket({
  socket,
  roomId,
  nickname,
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
  const [endedRoundTargetCharCount, setEndedRoundTargetCharCount] = useState(0);
  const [typingEndStamp, setTypingEndStamp] = useState<{
    tick: number;
    roundNumber: number;
  } | null>(null);

  const submittedRef = useRef(false);
  const currentRoundRef = useRef<TypingStartPayload | null>(null);
  const totalScoreRef = useRef(0);
  const onEndRef = useRef(onEnd);
  const nicknameRef = useRef(nickname);
  nicknameRef.current = nickname;
  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

  const currentRound = useMinigameSync<TypingStartPayload>(
    {
      startEvent: "TYPING_START",
      // useMinigameSync는 READY publish 안 함 (BE 절대시각 broadcast 모델)
      socket,
      roomId,
      normalize: normalizeMzTypingStart,
      extraEvents: {
        TYPING_END: (payload) => {
          const words = currentRoundRef.current?.words ?? [];
          setEndedRoundTargetCharCount(mzRoundTargetCodePointCount(words));
          setRoundLeaderboard(normalizeTypingEndPayload(payload));
          const rn = currentRoundRef.current?.roundNumber ?? 0;
          setTypingEndStamp((s) => ({
            tick: (s?.tick ?? 0) + 1,
            roundNumber: rn,
          }));
        },
        TYPING_RESULT: (payload) => {
          const result = payload as TypingResultPayload;
          setPersonalResult(result);
        },
        GAME_INTERMEDIATE_RANK: (payload) => {
          const rows = parseRoomTotalRankPayload(payload);
          const mine = rows.find((r) => r.nickname === nicknameRef.current);
          if (mine != null) {
            totalScoreRef.current = mine.score;
            setTotalScore(mine.score);
          }
        },
        GAME_END: (payload) => {
          const rows = parseRoomTotalRankPayload(payload);
          const mine = rows.find((r) => r.nickname === nicknameRef.current);
          if (mine != null) {
            totalScoreRef.current = mine.score;
            setTotalScore(mine.score);
          }
          onEndRef.current?.(
            totalScoreRef.current,
            rows.length > 0 ? rows : undefined,
          );
          setIsGameOver(true);
        },
      },
    },
  );

  currentRoundRef.current = currentRound;

  // 새 라운드 START마다 제출 플래그만 초기화 (리더보드/RESULT는 TYPING_END/RESULT로 덮어쓰며,
  // 여기서 null 처리하면 다음 라운드 START가 RESULT보다 먼저 올 때 결과 화면이 깨짐)
  useEffect(() => {
    if (!currentRound) return;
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
      submittedRef.current = true;
      try {
        socket.publish({
          destination: `/app/room/${roomId}`,
          body: JSON.stringify({
            eventType: "TYPING_SUBMIT",
            payload,
          }),
        });
      } catch {
        // publish 실패 시 재시도 가능하도록 플래그 원복
        submittedRef.current = false;
      }
    },
    [socket, roomId],
  );

  return {
    connected,
    currentRound,
    roundLeaderboard,
    personalResult,
    endedRoundTargetCharCount,
    typingEndStamp,
    totalScore,
    isGameOver,
    lastError,
    submitTyping,
  };
}

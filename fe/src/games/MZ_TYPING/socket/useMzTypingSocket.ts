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

/** BE는 guest 미조회 시 nickname을 null로 내려보낼 수 있음 — 기존 typeof === "string" 가드면 행 전체가 탈락해 리더보드가 비었음. */
function toFiniteNumber(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function normalizeTypingNickname(v: unknown): string {
  if (typeof v === "string") return v.trim() || "익명";
  if (v == null) return "익명";
  const s = String(v).trim();
  return s || "익명";
}

function rawRowToTypingEndEntry(raw: unknown): TypingEndEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const rank = toFiniteNumber(o.rank);
  /** BE 신규 스키마는 matchedWordCount만 — 구버전은 score */
  const mwRaw =
    o.matchedWordCount ??
    (o as Record<string, unknown>).matched_word_count ??
    o.score;
  const wordsParsed = toFiniteNumber(mwRaw);
  if (rank === null || wordsParsed === null) return null;
  const matchedWordCount = Math.max(0, Math.trunc(wordsParsed));
  return {
    nickname: normalizeTypingNickname(o.nickname),
    rank,
    matchedWordCount,
    score: matchedWordCount,
  };
}

/** BE TypingEndBroadcast 또는 레거시(배열만) TYPING_END 본문 파싱. */
function parseTypingEndInbound(raw: unknown): {
  rows: TypingEndPayload;
  serverTargetCharCount: number | null;
  serverRoundNumber: number | null;
} {
  let serverTargetCharCount: number | null = null;
  let serverRoundNumber: number | null = null;
  let rowsRaw: unknown = raw;

  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const o = raw as Record<string, unknown>;
    const tc = toFiniteNumber(o.targetCharCount);
    const rn = toFiniteNumber(o.roundNumber);
    if (tc !== null) serverTargetCharCount = Math.trunc(tc);
    if (rn !== null) serverRoundNumber = Math.trunc(rn);
    const lb = o.leaderboard;
    if (Array.isArray(lb)) rowsRaw = lb;
  }

  const rows = extractTypingEndRows(rowsRaw)
    .map(rawRowToTypingEndEntry)
    .filter((e): e is TypingEndEntry => e !== null);

  return { rows, serverTargetCharCount, serverRoundNumber };
}

/** TYPING_END payload: 배열 본문 또는 흔한 래핑 키에서 리더보드 배열 추출. */
function extractTypingEndRows(raw: unknown, depth = 0): unknown[] {
  if (depth > 6) return [];
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== "object") return [];
  const o = raw as Record<string, unknown>;
  const keys = [
    "leaderboard",
    "rankings",
    "entries",
    "data",
    "items",
    "list",
    "results",
    "payload",
  ];
  for (const k of keys) {
    const v = o[k];
    if (Array.isArray(v)) return v;
  }
  const nested = o.payload;
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    return extractTypingEndRows(nested, depth + 1);
  }
  return [];
}

/** BE RoomTotalScoreResponse[] (TYPING_ROOM_CUMULATIVE / GAME_INTERMEDIATE_RANK / GAME_END). */
function parseRoomTotalRankPayload(raw: unknown): RankEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: RankEntry[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const o = row as Record<string, unknown>;
    const rank = toFiniteNumber(o.rank);
    const score = toFiniteNumber(o.score);
    if (rank === null || score === null) continue;
    out.push({
      nickname: normalizeTypingNickname(o.nickname),
      rank,
      score,
    });
  }
  return out;
}

/** 닉네임 매칭(게스트 null → 익명) 실패 시 1인 방 등에서 내 누적 행 추정. */
function pickMyRoomRank(rows: RankEntry[], myNickname: string): RankEntry | undefined {
  const trimmed = myNickname.trim();
  const mine = rows.find((r) => r.nickname === trimmed);
  if (mine) return mine;
  if (rows.length === 1) return rows[0];
  return undefined;
}

/** BE TypingStartResponse → 클라이언트 페이로드 (필수 필드 누락 시 null). */
function normalizeMzTypingStart(raw: unknown): TypingStartPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const matchId = typeof o.matchId === "string" ? o.matchId : null;
  const serverNow = typeof o.serverNow === "number" ? o.serverNow : null;
  const scheduledStartAt =
    typeof o.scheduledStartAt === "number" ? o.scheduledStartAt : null;
  const playStartsAtEpochMs = toFiniteNumber(
    o.playStartsAtEpochMs ??
      (o as Record<string, unknown>).play_starts_at_epoch_ms,
  );
  const playEndsAtEpochMs = toFiniteNumber(
    o.playEndsAtEpochMs ??
      (o as Record<string, unknown>).play_ends_at_epoch_ms,
  );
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
  const out: TypingStartPayload = {
    matchId,
    serverNow,
    scheduledStartAt,
    durationSeconds,
    roundNumber,
    totalRounds,
    words,
  };
  if (playStartsAtEpochMs !== null) {
    out.playStartsAtEpochMs = Math.trunc(playStartsAtEpochMs);
  }
  if (playEndsAtEpochMs !== null) {
    out.playEndsAtEpochMs = Math.trunc(playEndsAtEpochMs);
  }
  return out;
}

export interface UseMzTypingSocketOptions {
  socket: Client;
  roomId: string;
  nickname: string;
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
  /**
   * 서버 playEnds 시각에 올라오는 신호 — 같은 라운드 GameScreen에서 즉시 SUBMIT.
   * TYPING_END(리더보드)보다 항상 먼저 브로드캐스트된다.
   */
  roundCloseStamp: { tick: number; roundNumber: number } | null;
  totalScore: number;
  isGameOver: boolean;
  lastError: SocketErrorPayload | null;
  submitTyping: (payload: TypingSubmitPayload) => void;
}

export function useMzTypingSocket({
  socket,
  roomId,
  nickname,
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
  const [roundCloseStamp, setRoundCloseStamp] = useState<{
    tick: number;
    roundNumber: number;
  } | null>(null);

  const submittedRef = useRef(false);
  const currentRoundRef = useRef<TypingStartPayload | null>(null);
  const totalScoreRef = useRef(0);
  const nicknameRef = useRef(nickname);
  nicknameRef.current = nickname;

  const applyRoomTotalRankToState = useCallback((payload: unknown) => {
    const rows = parseRoomTotalRankPayload(payload);
    const mine = pickMyRoomRank(rows, nicknameRef.current);
    if (mine != null) {
      totalScoreRef.current = mine.score;
      setTotalScore(mine.score);
    }
  }, []);

  const currentRound = useMinigameSync<TypingStartPayload>(
    {
      startEvent: "TYPING_START",
      // useMinigameSync는 READY publish 안 함 (BE 절대시각 broadcast 모델)
      socket,
      roomId,
      normalize: normalizeMzTypingStart,
      extraEvents: {
        TYPING_ROUND_CLOSE: (payload) => {
          const o = payload as Record<string, unknown>;
          const rn = toFiniteNumber(
            o.roundNumber ?? o.round_number,
          );
          if (rn === null) return;
          setRoundCloseStamp((s) => ({
            tick: (s?.tick ?? 0) + 1,
            roundNumber: Math.trunc(rn),
          }));
        },
        TYPING_END: (payload) => {
          const parsed = parseTypingEndInbound(payload);
          const words = currentRoundRef.current?.words ?? [];
          const fallbackTarget = mzRoundTargetCodePointCount(words);
          // 서버가 0을내면 `??` 폴백이 동작하지 않음(0은 nullish 아님). 양수일 때만 서버값 채택.
          const serverTc = parsed.serverTargetCharCount;
          setEndedRoundTargetCharCount(
            serverTc != null && serverTc > 0 ? serverTc : fallbackTarget,
          );
          setRoundLeaderboard(parsed.rows);
          const rn =
            parsed.serverRoundNumber ??
            currentRoundRef.current?.roundNumber ??
            0;
          setTypingEndStamp((s) => ({
            tick: (s?.tick ?? 0) + 1,
            roundNumber: rn,
          }));
        },
        TYPING_RESULT: (payload) => {
          const result = payload as TypingResultPayload;
          setPersonalResult(result);
        },
        TYPING_ROOM_CUMULATIVE: (payload) => {
          applyRoomTotalRankToState(payload);
        },
        GAME_INTERMEDIATE_RANK: (payload) => {
          applyRoomTotalRankToState(payload);
        },
        GAME_END: (payload) => {
          applyRoomTotalRankToState(payload);
          // END_MINIGAME은 TypingBattleGame에서 최종 화면 진입 후 발행(GamePage는 건드리지 않음).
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
    setRoundCloseStamp(null);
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
          submittedRef.current = false;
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
    roundCloseStamp,
    totalScore,
    isGameOver,
    lastError,
    submitTyping,
  };
}

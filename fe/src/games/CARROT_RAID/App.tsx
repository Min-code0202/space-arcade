import { useCallback, useEffect, useRef, useState } from "react";
import type { Client, IMessage } from "@stomp/stompjs";

import { CarrotDefenseGame } from "./CarrotDefenseGame";
import WaitingForOthers from "../../components/WaitingForOthers";
import {
  useMinigameSync,
  useScheduledFlowStart,
  useServerClock,
  toEpochMs,
  type MinigameStartCommon,
} from "../../lib/minigameSync";
import type {
  EndMinigamePayload,
  RankMinigamePayload,
  RankUpdateMinigamePayload,
  ScoreUpdateMinigamePayload,
  StartMinigamePayload,
} from "./socket/types";

const ERROR_QUEUE = "/user/queue/errors";
const ROOM_DEST = (roomId: string) => `/app/room/${roomId}`;

const CARROT_EVENTS = {
  READY: "CARROT_READY",
  SCORE_UPDATE: "CARROT_SCORE_UPDATE",
  END: "CARROT_END_MINIGAME",
  START: "CARROT_START",
  RANK_UPDATE: "CARROT_RANKING_UPDATE",
  RANK_FINAL: "CARROT_FINAL_RANKING",
  ERROR: "CARROT_ERROR",
} as const;

const SCORE_SEND_INTERVAL_MS = 1000;

export interface CarrotRaidAppProps {
  roomId: string;
  myNickname: string;
  socket: Client;
  onEnd: (score: number) => void;
}

// BE → FE 변환: ISO 문자열은 epoch ms로 정규화. 필수 필드 누락 시 null 반환 (matchInfo 미세팅).
function normalizeCarrotStart(raw: unknown): StartMinigamePayload | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const matchId = typeof r.matchId === "string" ? r.matchId : null;
  const serverNow = toEpochMs(r.serverNow);
  const scheduledStartAt = toEpochMs(r.scheduledStartAt);
  const seed = typeof r.seed === "number" ? r.seed : null;
  const readyDurationMs =
    typeof r.readyDurationMs === "number" ? r.readyDurationMs : null;
  const phase1DurationMs =
    typeof r.phase1DurationMs === "number" ? r.phase1DurationMs : null;
  const transitionDurationMs =
    typeof r.transitionDurationMs === "number" ? r.transitionDurationMs : null;
  const phase2DurationMs =
    typeof r.phase2DurationMs === "number" ? r.phase2DurationMs : null;
  if (
    matchId == null ||
    serverNow == null ||
    scheduledStartAt == null ||
    seed == null ||
    readyDurationMs == null ||
    phase1DurationMs == null ||
    transitionDurationMs == null ||
    phase2DurationMs == null
  ) {
    return null;
  }
  return {
    matchId,
    serverNow,
    scheduledStartAt,
    seed,
    readyDurationMs,
    phase1DurationMs,
    transitionDurationMs,
    phase2DurationMs,
  };
}

// StartMinigamePayload는 MinigameStartCommon을 자연스럽게 만족 (matchId/serverNow/scheduledStartAt).
// 타입 만족 확인용 컴파일타임 어설션.
type _AssertStartIsCommon = StartMinigamePayload extends MinigameStartCommon
  ? true
  : never;
const _assertStartIsCommon: _AssertStartIsCommon = true;
void _assertStartIsCommon;

function parseEnvelope(body: string): {
  key: string;
  payload: unknown;
} | null {
  try {
    const parsed = JSON.parse(body) as {
      eventType?: unknown;
      type?: unknown;
      payload?: unknown;
    };
    const eventType =
      typeof parsed.eventType === "string" ? parsed.eventType : undefined;
    const type = typeof parsed.type === "string" ? parsed.type : undefined;
    const key = eventType ?? type;
    if (!key) return null;
    return { key, payload: parsed.payload };
  } catch {
    return null;
  }
}

export default function CarrotRaidApp({
  roomId,
  myNickname,
  socket,
  onEnd,
}: CarrotRaidAppProps) {
  const nickname = myNickname?.trim() || "Me";
  const [liveRanking, setLiveRanking] =
    useState<RankUpdateMinigamePayload | null>(null);
  const [finalRanking, setFinalRanking] = useState<RankMinigamePayload | null>(
    null,
  );

  const pendingScoreRef = useRef<ScoreUpdateMinigamePayload | null>(null);
  const lastSentScoreRef = useRef<ScoreUpdateMinigamePayload | null>(null);
  const endSentRef = useRef(false);

  // 공용 START/READY 라이프사이클: buffer consume + 구독 + READY publish 일괄 처리.
  // RANK_UPDATE / RANK_FINAL는 같은 채널을 타고 오므로 extraEvents에서 분기.
  const matchInfoFromSync = useMinigameSync<StartMinigamePayload>({
    startEvent: CARROT_EVENTS.START,
    socket,
    roomId,
    normalize: normalizeCarrotStart,
    extraEvents: {
      [CARROT_EVENTS.RANK_UPDATE]: (payload) =>
        setLiveRanking(payload as RankUpdateMinigamePayload),
      [CARROT_EVENTS.RANK_FINAL]: (payload) =>
        setFinalRanking(payload as RankMinigamePayload),
    },
  });

  // DEV: 소켓이 없으면 BE의 CARROT_START 응답이 없으므로 mock matchInfo를 주입한다.
  // 운영에서는 socket이 있어 useMinigameSync가 실제 matchInfo를 채운다 (이 effect는 no-op).
  const [devMatchInfo, setDevMatchInfo] = useState<StartMinigamePayload | null>(
    null,
  );
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (socket?.connected) return;
    if (matchInfoFromSync || devMatchInfo) return;

    const READY_MS = 6_000;
    const now = Date.now();
    setDevMatchInfo({
      matchId: "dev-match",
      serverNow: now,
      scheduledStartAt: now + READY_MS,
      seed: 12345,
      readyDurationMs: READY_MS,
      phase1DurationMs: 25_000,
      transitionDurationMs: 6_000,
      phase2DurationMs: 25_000,
    });
  }, [socket, matchInfoFromSync, devMatchInfo]);

  const matchInfo = matchInfoFromSync ?? devMatchInfo;

  // scheduledStartAt까지 대기 — 모든 클라이언트 동시 시퀀스 시작 보장.
  // 도달 전엔 WaitingForOthers, 도달 후엔 CarrotDefenseGame 자기 ready phase 시작.
  const flowStarted = useScheduledFlowStart(matchInfo);

  // BE serverNow 기반 wall-clock 보정 — matchInfo 도착 시점에 동기 캡처.
  // CarrotDefenseGame mount 시점(flowStarted=true)이 아니라 matchInfo 받은 시점 기준이라
  // offset이 정확함. matchInfo가 scheduledStartAt 전에 도착해도 ready phase 부풀어보임 방지.
  const { getServerTime } = useServerClock(matchInfo);

  // 에러 전용 구독 (useMinigameSync는 ROOM_TOPIC + PRIVATE만 다룸)
  useEffect(() => {
    if (!socket || !roomId) return;
    const onError = (message: IMessage) => {
      const env = parseEnvelope(message.body);
      if (!env || env.key !== CARROT_EVENTS.ERROR) return;
      const payload = env.payload as
        | { code?: string; message?: string }
        | undefined;
      console.error(
        `[CARROT_RAID] server error ${payload?.code ?? "UNKNOWN"}: ${payload?.message ?? "알 수 없는 오류"}`,
      );
    };
    const sub = socket.subscribe(ERROR_QUEUE, onError);
    return () => sub.unsubscribe();
  }, [socket, roomId]);

  // Throttled score broadcasting (1s, skip when unchanged)
  useEffect(() => {
    if (!socket || !roomId) return;
    const interval = window.setInterval(() => {
      const pending = pendingScoreRef.current;
      if (!pending || !socket.connected) return;
      const last = lastSentScoreRef.current;
      if (
        last &&
        last.score === pending.score &&
        last.combo === pending.combo
      ) {
        return;
      }
      socket.publish({
        destination: ROOM_DEST(roomId),
        body: JSON.stringify({
          eventType: CARROT_EVENTS.SCORE_UPDATE,
          payload: pending,
        }),
      });
      lastSentScoreRef.current = pending;
    }, SCORE_SEND_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [socket, roomId]);

  const sendScore = useCallback((payload: ScoreUpdateMinigamePayload) => {
    pendingScoreRef.current = payload;
  }, []);

  const sendEnd = useCallback(
    (payload: EndMinigamePayload) => {
      if (endSentRef.current) return;
      endSentRef.current = true;
      // 점수는 즉시 BE에 publish → BE가 모든 참가자 종료 감지하면 CARROT_FINAL_RANKING(PRIVATE) 발송 →
      // 클라이언트 finalRanking state 자동 갱신 → FinalResultCard가 진짜 final 데이터로 갱신.
      // onEnd는 호출하지 않는다. BE가 7초 schedule 후 GameEndedEvent → GAME_INTERMEDIATE_RANK 발송하면
      // GamePage가 자동으로 between-games로 전환하며 게임 모듈이 unmount된다.
      if (socket?.connected && roomId) {
        socket.publish({
          destination: ROOM_DEST(roomId),
          body: JSON.stringify({
            eventType: CARROT_EVENTS.END,
            payload,
          }),
        });
      } else {
        // DEV: 소켓이 없으면 BE 응답이 없으므로 7초 후 fallback으로 onEnd 호출.
        window.setTimeout(() => onEnd?.(payload.score), 7000);
      }
    },
    [socket, roomId, onEnd],
  );

  // matchInfo 미수신 또는 scheduledStartAt 도달 전: 대기 화면.
  // matchInfo는 mount 시 buffer consume 또는 START 수신으로 채워짐.
  // 도달 전에는 CarrotDefenseGame을 mount하지 않아 ready phase가 너무 일찍 시작 안 함.
  if (!matchInfo || !flowStarted) {
    return (
      <div className="relative w-full h-full">
        <WaitingForOthers />
      </div>
    );
  }

  return (
    <CarrotDefenseGame
      nickname={nickname}
      matchInfo={matchInfo}
      liveRanking={liveRanking}
      finalRanking={finalRanking}
      sendScore={sendScore}
      sendEnd={sendEnd}
      getServerTime={getServerTime}
    />
  );
}

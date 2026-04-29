import { useCallback, useEffect, useRef, useState } from "react";
import type { Client, IMessage } from "@stomp/stompjs";

import { CarrotDefenseGame } from "./CarrotDefenseGame";
import { useRoomStore } from "../../store/roomStore";
import type {
  EndMinigamePayload,
  RankMinigamePayload,
  RankUpdateMinigamePayload,
  ScoreUpdateMinigamePayload,
  StartMinigamePayload,
} from "./socket/types";

const PRIVATE_QUEUE = "/user/queue/private";
const ERROR_QUEUE = "/user/queue/errors";
const ROOM_TOPIC = (roomId: string) => `/topic/room/${roomId}`;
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
  const [matchInfo, setMatchInfo] = useState<StartMinigamePayload | null>(null);
  const [liveRanking, setLiveRanking] =
    useState<RankUpdateMinigamePayload | null>(null);
  const [finalRanking, setFinalRanking] = useState<RankMinigamePayload | null>(
    null,
  );

  const pendingScoreRef = useRef<ScoreUpdateMinigamePayload | null>(null);
  const lastSentScoreRef = useRef<ScoreUpdateMinigamePayload | null>(null);
  const endSentRef = useRef(false);

  // DEV: 소켓이 없으면 백엔드의 CARROT_START 대신 mock matchInfo 주입해
  // 즉시 게임 진행이 가능하도록 한다 (운영에서는 socket 있어 이 effect는 no-op).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (socket?.connected) return;
    if (matchInfo) return;

    // gameConfig.ts의 기본값과 일치 (READY 6s, PHASE1 25s, TRANSITION 6s, PHASE2 25s)
    const READY_MS = 6_000;
    const now = new Date();
    const scheduled = new Date(now.getTime() + READY_MS);
    setMatchInfo({
      matchId: "dev-match",
      serverNow: now.toISOString(),
      scheduledStartAt: scheduled.toISOString(),
      seed: 12345,
      readyDurationMs: READY_MS,
      phase1DurationMs: 25_000,
      transitionDurationMs: 6_000,
      phase2DurationMs: 25_000,
    });
  }, [socket, matchInfo]);

  // Subscribe + publish READY
  useEffect(() => {
    if (!socket || !roomId) return;

    const onIncoming = (message: IMessage) => {
      const env = parseEnvelope(message.body);
      if (!env) {
        console.log("[CARROT App.onIncoming] (parse fail)", message.body);
        return;
      }
      console.log("[CARROT App.onIncoming]", env.key, env.payload);
      switch (env.key) {
        case CARROT_EVENTS.START:
          setMatchInfo(env.payload as StartMinigamePayload);
          break;
        case CARROT_EVENTS.RANK_UPDATE:
          setLiveRanking(env.payload as RankUpdateMinigamePayload);
          break;
        case CARROT_EVENTS.RANK_FINAL:
          setFinalRanking(env.payload as RankMinigamePayload);
          break;
        default:
          break;
      }
    };

    const onError = (message: IMessage) => {
      const env = parseEnvelope(message.body);
      if (!env) return;
      if (env.key !== CARROT_EVENTS.ERROR) return;
      const payload = env.payload as
        | { code?: string; message?: string }
        | undefined;
      console.error(
        `[CARROT_RAID] server error ${payload?.code ?? "UNKNOWN"}: ${payload?.message ?? "알 수 없는 오류"}`,
      );
    };

    const subRoom = socket.subscribe(ROOM_TOPIC(roomId), onIncoming);
    const subPrivate = socket.subscribe(PRIVATE_QUEUE, onIncoming);
    const subError = socket.subscribe(ERROR_QUEUE, onError);

    const buffered = useRoomStore
      .getState()
      .consumeGameStart(CARROT_EVENTS.START);
    if (buffered) {
      setMatchInfo(buffered as StartMinigamePayload);
    }

    socket.publish({
      destination: ROOM_DEST(roomId),
      body: JSON.stringify({
        eventType: CARROT_EVENTS.READY,
        payload: {},
      }),
    });

    return () => {
      subRoom.unsubscribe();
      subPrivate.unsubscribe();
      subError.unsubscribe();
    };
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
      // (BE 수정 필요: CarrotRaidHandler.end()에서 finalizeMatch 후 GameEndedEvent를 7초 지연)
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

  return (
    <CarrotDefenseGame
      nickname={nickname}
      matchInfo={matchInfo}
      liveRanking={liveRanking}
      finalRanking={finalRanking}
      sendScore={sendScore}
      sendEnd={sendEnd}
    />
  );
}

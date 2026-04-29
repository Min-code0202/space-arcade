import { useCallback, useEffect, useRef, useState } from "react";
import type { Client, IMessage } from "@stomp/stompjs";

import { CarrotDefenseGame } from "./CarrotDefenseGame";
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
  const [finalRanking, setFinalRanking] =
    useState<RankMinigamePayload | null>(null);

  const pendingScoreRef = useRef<ScoreUpdateMinigamePayload | null>(null);
  const lastSentScoreRef = useRef<ScoreUpdateMinigamePayload | null>(null);
  const endSentRef = useRef(false);

  // Subscribe + publish READY
  useEffect(() => {
    if (!socket || !roomId) return;

    const onIncoming = (message: IMessage) => {
      const env = parseEnvelope(message.body);
      if (!env) return;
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
      if (!socket?.connected || !roomId) return;
      endSentRef.current = true;
      socket.publish({
        destination: ROOM_DEST(roomId),
        body: JSON.stringify({
          eventType: CARROT_EVENTS.END,
          payload,
        }),
      });
      onEnd?.(payload.score);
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

import { useCallback, useEffect, useRef, useState } from "react";
import type { Client, IMessage } from "@stomp/stompjs";

import { createPlumBlossomSlashClient } from "./socketClient";
import {
  BLOSSOM_EVENT_TYPES,
  type BlossomRankingUpdatePayload,
  type BlossomScoreUpdatePayload,
  type EndMinigamePayload,
  type GameLoadPayload,
  type IncomingMessage,
  type RankMinigamePayload,
  type SocketErrorPayload,
} from "./types";

const PLUM_BLOSSOM_SLASH_GAME_TYPE = "PLUM_BLOSSOM_SLASH";

const SCORE_SEND_INTERVAL_MS = 1000;

function roomActionDest(roomId: string) {
  return `/app/room/${roomId}`;
}

function roomTopic(roomId: string) {
  return `/topic/room/${roomId}`;
}

const PRIVATE_QUEUE = "/user/queue/private";
const ERROR_QUEUE = "/user/queue/errors";

function parseEnvelope(body: string): IncomingMessage | null {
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
    if (!key) {
      return null;
    }
    return {
      key,
      eventType,
      type,
      payload: parsed.payload,
    };
  } catch {
    return null;
  }
}

export interface UsePlumBlossomSlashSocketOptions {
  accessToken: string | undefined;
  roomId: string | undefined;
}

export interface UsePlumBlossomSlashSocketResult {
  connected: boolean;
  liveRanking: BlossomRankingUpdatePayload | null;
  finalRanking: RankMinigamePayload | null;
  lastError: SocketErrorPayload | null;
  gameLoadAt: number | null;
  sendScore: (payload: BlossomScoreUpdatePayload) => void;
  sendEnd: (payload: EndMinigamePayload) => void;
}

export function usePlumBlossomSlashSocket({
  accessToken,
  roomId,
}: UsePlumBlossomSlashSocketOptions): UsePlumBlossomSlashSocketResult {
  const [connected, setConnected] = useState(false);
  const [liveRanking, setLiveRanking] =
    useState<BlossomRankingUpdatePayload | null>(null);
  const [finalRanking, setFinalRanking] =
    useState<RankMinigamePayload | null>(null);
  const [lastError, setLastError] = useState<SocketErrorPayload | null>(null);
  const [gameLoadAt, setGameLoadAt] = useState<number | null>(null);

  const clientRef = useRef<Client | null>(null);
  const roomIdRef = useRef<string | undefined>(roomId);
  const pendingScoreRef = useRef<BlossomScoreUpdatePayload | null>(null);
  const lastSentScoreRef = useRef<BlossomScoreUpdatePayload | null>(null);
  const endSentRef = useRef(false);

  useEffect(() => {
    roomIdRef.current = roomId;
  }, [roomId]);

  useEffect(() => {
    if (!accessToken || !roomId) {
      return;
    }

    const client = createPlumBlossomSlashClient(accessToken);
    clientRef.current = client;

    const handleIncoming = (message: IMessage) => {
      const envelope = parseEnvelope(message.body);
      if (!envelope || !envelope.eventType) {
        return;
      }
      switch (envelope.key) {
        case BLOSSOM_EVENT_TYPES.RANKING_UPDATE:
          setLiveRanking(envelope.payload as BlossomRankingUpdatePayload);
          break;
        case BLOSSOM_EVENT_TYPES.FINAL_RANKING:
          setFinalRanking(envelope.payload as RankMinigamePayload);
          break;
        case BLOSSOM_EVENT_TYPES.GAME_LOAD: {
          const payload = envelope.payload as GameLoadPayload | undefined;
          if (payload?.gameType !== PLUM_BLOSSOM_SLASH_GAME_TYPE) {
            break;
          }
          setGameLoadAt(Date.now());
          break;
        }
        default:
          break;
      }
    };

    const handleError = (message: IMessage) => {
      const envelope = parseEnvelope(message.body);
      if (!envelope || !envelope.type) {
        return;
      }
      if (envelope.key !== BLOSSOM_EVENT_TYPES.ERROR) {
        return;
      }
      setLastError(
        (envelope.payload as SocketErrorPayload | undefined) ?? {
          message: "unknown",
        },
      );
    };

    client.onConnect = () => {
      setConnected(true);
      client.subscribe(roomTopic(roomId), handleIncoming);
      client.subscribe(PRIVATE_QUEUE, handleIncoming);
      client.subscribe(ERROR_QUEUE, handleError);
    };

    client.onDisconnect = () => {
      setConnected(false);
    };

    client.onWebSocketClose = () => {
      setConnected(false);
    };

    client.activate();

    return () => {
      void client.deactivate();
      clientRef.current = null;
      pendingScoreRef.current = null;
      lastSentScoreRef.current = null;
      endSentRef.current = false;
    };
  }, [accessToken, roomId]);

  useEffect(() => {
    if (gameLoadAt === null) {
      return;
    }
    const client = clientRef.current;
    const currentRoomId = roomIdRef.current;
    if (!client?.connected || !currentRoomId) {
      return;
    }
    client.publish({
      destination: roomActionDest(currentRoomId),
      body: JSON.stringify({
        eventType: BLOSSOM_EVENT_TYPES.JOIN,
        payload: {},
      }),
    });
  }, [gameLoadAt]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const client = clientRef.current;
      const pending = pendingScoreRef.current;
      const currentRoomId = roomIdRef.current;
      if (!client || !client.connected || !pending || !currentRoomId) {
        return;
      }
      const last = lastSentScoreRef.current;
      if (
        last &&
        last.score === pending.score &&
        last.floor === pending.floor &&
        last.lastSuccessAt === pending.lastSuccessAt
      ) {
        return;
      }
      client.publish({
        destination: roomActionDest(currentRoomId),
        body: JSON.stringify({
          eventType: BLOSSOM_EVENT_TYPES.SCORE_UPDATE,
          payload: pending,
        }),
      });
      lastSentScoreRef.current = pending;
    }, SCORE_SEND_INTERVAL_MS);

    return () => {
      window.clearInterval(interval);
    };
  }, []);

  const sendScore = useCallback((payload: BlossomScoreUpdatePayload) => {
    pendingScoreRef.current = payload;
  }, []);

  const sendEnd = useCallback((payload: EndMinigamePayload) => {
    if (endSentRef.current) {
      return;
    }
    const client = clientRef.current;
    const currentRoomId = roomIdRef.current;
    if (!client || !client.connected || !currentRoomId) {
      return;
    }
    endSentRef.current = true;
    client.publish({
      destination: roomActionDest(currentRoomId),
      body: JSON.stringify({
        eventType: BLOSSOM_EVENT_TYPES.END_MINIGAME,
        payload,
      }),
    });
  }, []);

  return {
    connected,
    liveRanking,
    finalRanking,
    lastError,
    gameLoadAt,
    sendScore,
    sendEnd,
  };
}

import { useCallback, useEffect, useRef, useState } from "react";
import type { Client, IMessage } from "@stomp/stompjs";

import { createCarrotRaidStompClient } from "./socketClient";
import {
  CARROT_EVENT_TYPES,
  CARROT_TYPES,
  type EndMinigamePayload,
  type GameLoadPayload,
  type RankMinigamePayload,
  type RankUpdateMinigamePayload,
  type ScoreUpdateMinigamePayload,
  type SocketErrorPayload,
  type StartMinigamePayload,
} from "./types";

const CARROT_RAID_GAME_TYPE = "CARROT_RAID";
const SCORE_SEND_INTERVAL_MS = 1000;

function roomActionDest(roomId: string) {
  return `/app/room/${roomId}`;
}

function roomTopic(roomId: string) {
  return `/topic/room/${roomId}`;
}

const PRIVATE_QUEUE = "/user/queue/private";
const ERROR_QUEUE = "/user/queue/errors";

interface ParsedEnvelope {
  key: string;
  eventType?: string;
  type?: string;
  payload: unknown;
}

function parseEnvelope(body: string): ParsedEnvelope | null {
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

export interface UseCarrotRaidSocketOptions {
  accessToken: string | undefined;
  roomId: string | undefined;
}

export interface UseCarrotRaidSocketResult {
  connected: boolean;
  matchInfo: StartMinigamePayload | null;
  liveRanking: RankUpdateMinigamePayload | null;
  finalRanking: RankMinigamePayload | null;
  lastError: SocketErrorPayload | null;
  gameLoadAt: number | null;
  sendScore: (payload: ScoreUpdateMinigamePayload) => void;
  sendEnd: (payload: EndMinigamePayload) => void;
}

export function useCarrotRaidSocket({
  accessToken,
  roomId,
}: UseCarrotRaidSocketOptions): UseCarrotRaidSocketResult {
  const [connected, setConnected] = useState(false);
  const [matchInfo, setMatchInfo] = useState<StartMinigamePayload | null>(null);
  const [liveRanking, setLiveRanking] =
    useState<RankUpdateMinigamePayload | null>(null);
  const [finalRanking, setFinalRanking] =
    useState<RankMinigamePayload | null>(null);
  const [lastError, setLastError] = useState<SocketErrorPayload | null>(null);
  const [gameLoadAt, setGameLoadAt] = useState<number | null>(null);

  const clientRef = useRef<Client | null>(null);
  const roomIdRef = useRef<string | undefined>(roomId);
  const pendingScoreRef = useRef<ScoreUpdateMinigamePayload | null>(null);
  const lastSentScoreRef = useRef<ScoreUpdateMinigamePayload | null>(null);
  const endSentRef = useRef(false);

  useEffect(() => {
    roomIdRef.current = roomId;
  }, [roomId]);

  useEffect(() => {
    if (!accessToken || !roomId) {
      return;
    }

    const client = createCarrotRaidStompClient(accessToken);
    clientRef.current = client;

    const handleIncoming = (message: IMessage) => {
      const envelope = parseEnvelope(message.body);
      if (!envelope || !envelope.eventType) {
        return;
      }
      switch (envelope.key) {
        case CARROT_TYPES.START:
          setMatchInfo(envelope.payload as StartMinigamePayload);
          break;
        case CARROT_TYPES.RANK_UPDATE:
          setLiveRanking(envelope.payload as RankUpdateMinigamePayload);
          break;
        case CARROT_TYPES.RANK_FINAL:
          setFinalRanking(envelope.payload as RankMinigamePayload);
          break;
        case CARROT_TYPES.GAME_LOAD: {
          const payload = envelope.payload as GameLoadPayload | undefined;
          if (payload?.gameType !== CARROT_RAID_GAME_TYPE) {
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
      if (envelope.key !== CARROT_TYPES.ERROR) {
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
        eventType: CARROT_EVENT_TYPES.READY,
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
        last.combo === pending.combo
      ) {
        return;
      }
      client.publish({
        destination: roomActionDest(currentRoomId),
        body: JSON.stringify({
          eventType: CARROT_EVENT_TYPES.SCORE_UPDATE,
          payload: pending,
        }),
      });
      lastSentScoreRef.current = pending;
    }, SCORE_SEND_INTERVAL_MS);

    return () => {
      window.clearInterval(interval);
    };
  }, []);

  const sendScore = useCallback((payload: ScoreUpdateMinigamePayload) => {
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
        eventType: CARROT_EVENT_TYPES.END,
        payload,
      }),
    });
  }, []);

  return {
    connected,
    matchInfo,
    liveRanking,
    finalRanking,
    lastError,
    gameLoadAt,
    sendScore,
    sendEnd,
  };
}

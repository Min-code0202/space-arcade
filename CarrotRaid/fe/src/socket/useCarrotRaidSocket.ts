import { useCallback, useEffect, useRef, useState } from "react";
import type { Client, IMessage } from "@stomp/stompjs";

import { createCarrotRaidStompClient } from "./socketClient";
import {
  CARROT_EVENT_TYPES,
  CARROT_TYPES,
  type EndMinigamePayload,
  type RankMinigamePayload,
  type RankUpdateMinigamePayload,
  type ScoreUpdateMinigamePayload,
  type SocketEnvelope,
  type SocketErrorPayload,
  type StartMinigamePayload,
} from "./types";

function roomActionDest(roomId: string) {
  return `/app/room/${roomId}`;
}

function roomTopic(roomId: string) {
  return `/topic/room/${roomId}`;
}

const PRIVATE_QUEUE = "/user/queue/private";
const ERROR_QUEUE = "/user/queue/errors";

function parseEnvelope<T = unknown>(body: string): SocketEnvelope<T> | null {
  try {
    const parsed = JSON.parse(body) as unknown;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof (parsed as { type?: unknown }).type !== "string"
    ) {
      return null;
    }
    return parsed as SocketEnvelope<T>;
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

  const clientRef = useRef<Client | null>(null);
  const roomIdRef = useRef<string | undefined>(roomId);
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
      if (!envelope) {
        return;
      }
      switch (envelope.type) {
        case CARROT_TYPES.START:
          setMatchInfo(
            (envelope as SocketEnvelope<StartMinigamePayload>).payload,
          );
          break;
        case CARROT_TYPES.RANK_UPDATE:
          setLiveRanking(
            (envelope as SocketEnvelope<RankUpdateMinigamePayload>).payload,
          );
          break;
        case CARROT_TYPES.RANK_FINAL:
          setFinalRanking(
            (envelope as SocketEnvelope<RankMinigamePayload>).payload,
          );
          break;
        default:
          break;
      }
    };

    const handleError = (message: IMessage) => {
      const envelope = parseEnvelope<SocketErrorPayload>(message.body);
      if (!envelope) {
        return;
      }
      setLastError(envelope.payload ?? { message: "unknown" });
    };

    client.onConnect = () => {
      setConnected(true);
      client.subscribe(roomTopic(roomId), handleIncoming);
      client.subscribe(PRIVATE_QUEUE, handleIncoming);
      client.subscribe(ERROR_QUEUE, handleError);
      client.publish({
        destination: roomActionDest(roomId),
        body: JSON.stringify({
          eventType: CARROT_EVENT_TYPES.READY,
          payload: {},
        }),
      });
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
      endSentRef.current = false;
    };
  }, [accessToken, roomId]);

  const sendScore = useCallback((payload: ScoreUpdateMinigamePayload) => {
    const client = clientRef.current;
    const currentRoomId = roomIdRef.current;
    if (!client || !client.connected || !currentRoomId) {
      return;
    }
    client.publish({
      destination: roomActionDest(currentRoomId),
      body: JSON.stringify({
        eventType: CARROT_EVENT_TYPES.SCORE_UPDATE,
        payload,
      }),
    });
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
    sendScore,
    sendEnd,
  };
}

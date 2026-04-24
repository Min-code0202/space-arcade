import { useCallback, useEffect, useRef, useState } from 'react';
import { GEOMETRY_EVENT_TYPES, GEOMETRY_TYPES } from './types.js';

const PRIVATE_QUEUE = '/user/queue/private';
const ERROR_QUEUE   = '/user/queue/errors';
const DEFAULT_WS_URL = 'ws://localhost:8080/ws-connect';

function roomActionDest(roomId) { return `/app/room/${roomId}`; }
function roomTopic(roomId)      { return `/topic/room/${roomId}`; }

function parseEnvelope(body) {
  try {
    const parsed = JSON.parse(body);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.type !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

// @stomp/stompjs 는 통합 플랫폼 연결 시에만 필요한 optional dep.
// 변수-지정자 + @vite-ignore 로 번들러 정적 분석을 회피 — 미설치 상태에서도 빌드 통과.
async function loadStompClient() {
  const moduleName = '@stomp/stompjs';
  try {
    const mod = await import(/* @vite-ignore */ moduleName);
    return mod.Client;
  } catch (err) {
    console.warn('[useGeometryDashSocket] @stomp/stompjs not installed — skipping socket layer.', err);
    return null;
  }
}

export function useGeometryDashSocket({ accessToken, roomId }) {
  const [connected,    setConnected]    = useState(false);
  const [matchInfo,    setMatchInfo]    = useState(null);
  const [liveRanking,  setLiveRanking]  = useState(null);
  const [finalRanking, setFinalRanking] = useState(null);
  const [lastError,    setLastError]    = useState(null);

  const clientRef  = useRef(null);
  const roomIdRef  = useRef(roomId);
  const endSentRef = useRef(false);

  useEffect(() => { roomIdRef.current = roomId; }, [roomId]);

  useEffect(() => {
    if (!accessToken || !roomId) return undefined;

    let cancelled = false;
    let client = null;

    (async () => {
      const StompClient = await loadStompClient();
      if (cancelled || !StompClient) return;

      client = new StompClient({
        brokerURL: import.meta.env.VITE_MINIGAME_WS_URL ?? DEFAULT_WS_URL,
        connectHeaders: { Authorization: `Bearer ${accessToken}` },
        reconnectDelay: 4000,
      });
      clientRef.current = client;

      const handleIncoming = (message) => {
        const env = parseEnvelope(message.body);
        if (!env) return;
        switch (env.type) {
          case GEOMETRY_TYPES.START:       setMatchInfo(env.payload); break;
          case GEOMETRY_TYPES.RANK_UPDATE: setLiveRanking(env.payload); break;
          case GEOMETRY_TYPES.RANK_FINAL:  setFinalRanking(env.payload); break;
          default: break;
        }
      };

      const handleError = (message) => {
        const env = parseEnvelope(message.body);
        if (!env) return;
        setLastError(env.payload ?? { message: 'unknown' });
      };

      client.onConnect = () => {
        setConnected(true);
        client.subscribe(roomTopic(roomId), handleIncoming);
        client.subscribe(PRIVATE_QUEUE, handleIncoming);
        client.subscribe(ERROR_QUEUE,   handleError);
        client.publish({
          destination: roomActionDest(roomId),
          body: JSON.stringify({ eventType: GEOMETRY_EVENT_TYPES.READY, payload: {} }),
        });
      };
      client.onDisconnect     = () => setConnected(false);
      client.onWebSocketClose = () => setConnected(false);

      client.activate();
    })();

    return () => {
      cancelled = true;
      if (client) void client.deactivate();
      clientRef.current = null;
      endSentRef.current = false;
    };
  }, [accessToken, roomId]);

  const sendScore = useCallback((payload) => {
    const client = clientRef.current;
    const rid    = roomIdRef.current;
    if (!client || !client.connected || !rid) return;
    client.publish({
      destination: roomActionDest(rid),
      body: JSON.stringify({ eventType: GEOMETRY_EVENT_TYPES.SCORE_UPDATE, payload }),
    });
  }, []);

  const sendEnd = useCallback((payload) => {
    if (endSentRef.current) return;
    const client = clientRef.current;
    const rid    = roomIdRef.current;
    if (!client || !client.connected || !rid) return;
    endSentRef.current = true;
    client.publish({
      destination: roomActionDest(rid),
      body: JSON.stringify({ eventType: GEOMETRY_EVENT_TYPES.END, payload }),
    });
  }, []);

  return { connected, matchInfo, liveRanking, finalRanking, lastError, sendScore, sendEnd };
}

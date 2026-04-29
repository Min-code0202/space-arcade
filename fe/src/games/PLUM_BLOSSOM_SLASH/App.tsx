import { useCallback, useEffect, useRef, useState } from "react";
import type { Client, IMessage } from "@stomp/stompjs";

import { PlumBlossomSlashModule } from "./components/PlumBlossomSlashModule";
import type {
  PlumBlossomSlashResult,
  RankingParticipant,
} from "./types";

const PRIVATE_QUEUE = "/user/queue/private";
const ERROR_QUEUE = "/user/queue/errors";
const ROOM_TOPIC = (roomId: string) => `/topic/room/${roomId}`;
const ROOM_DEST = (roomId: string) => `/app/room/${roomId}`;

const BLOSSOM_EVENTS = {
  JOIN: "BLOSSOM_JOIN",
  SCORE_UPDATE: "BLOSSOM_SCORE_UPDATE",
  END_MINIGAME: "BLOSSOM_END_MINIGAME",
  RANKING_UPDATE: "BLOSSOM_RANKING_UPDATE",
  FINAL_RANKING: "BLOSSOM_FINAL_RANKING",
  ERROR: "BLOSSOM_ERROR",
} as const;

const SCORE_SEND_INTERVAL_MS = 1000;

interface BlossomRankingParticipant {
  nickname: string;
  score: number;
  floor: number;
  lastSuccessAt: number;
  rank: number;
}

interface BlossomRankingUpdatePayload {
  participants: BlossomRankingParticipant[];
  updatedAt: string;
}

interface ScorePayload {
  score: number;
  floor: number;
  lastSuccessAt: number;
}

interface EndPayload {
  score: number;
}

export interface PlumBlossomSlashAppProps {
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

export default function PlumBlossomSlashApp({
  roomId,
  myNickname,
  socket,
  onEnd,
}: PlumBlossomSlashAppProps) {
  const playerName = myNickname?.trim() || "나";
  const [serverRanking, setServerRanking] =
    useState<BlossomRankingUpdatePayload | null>(null);
  const [gameLoadAt] = useState(() => Date.now());

  const pendingScoreRef = useRef<ScorePayload | null>(null);
  const lastSentScoreRef = useRef<ScorePayload | null>(null);
  const endSentRef = useRef(false);

  // Subscribe to game-specific events + send JOIN
  useEffect(() => {
    if (!socket || !roomId) return;

    const onIncoming = (message: IMessage) => {
      const env = parseEnvelope(message.body);
      if (!env) return;
      if (env.key === BLOSSOM_EVENTS.RANKING_UPDATE) {
        setServerRanking(env.payload as BlossomRankingUpdatePayload);
      }
      // FINAL_RANKING / GAME_INTERMEDIATE_RANK / GAME_END are handled by shell
    };

    const onError = (message: IMessage) => {
      const env = parseEnvelope(message.body);
      if (!env) return;
      if (env.key !== BLOSSOM_EVENTS.ERROR) return;
      const payload = env.payload as
        | { code?: string; message?: string }
        | undefined;
      console.error(
        `[PLUM_BLOSSOM_SLASH] server error ${payload?.code ?? "UNKNOWN"}: ${payload?.message ?? "알 수 없는 오류"}`,
      );
    };

    const subRoom = socket.subscribe(ROOM_TOPIC(roomId), onIncoming);
    const subPrivate = socket.subscribe(PRIVATE_QUEUE, onIncoming);
    const subError = socket.subscribe(ERROR_QUEUE, onError);

    socket.publish({
      destination: ROOM_DEST(roomId),
      body: JSON.stringify({
        eventType: BLOSSOM_EVENTS.JOIN,
        payload: {},
      }),
    });

    return () => {
      subRoom.unsubscribe();
      subPrivate.unsubscribe();
      subError.unsubscribe();
    };
  }, [socket, roomId]);

  // Throttled score broadcasting (skip if unchanged)
  useEffect(() => {
    if (!socket || !roomId) return;
    const interval = window.setInterval(() => {
      const pending = pendingScoreRef.current;
      if (!pending || !socket.connected) return;
      const last = lastSentScoreRef.current;
      if (
        last &&
        last.score === pending.score &&
        last.floor === pending.floor &&
        last.lastSuccessAt === pending.lastSuccessAt
      ) {
        return;
      }
      socket.publish({
        destination: ROOM_DEST(roomId),
        body: JSON.stringify({
          eventType: BLOSSOM_EVENTS.SCORE_UPDATE,
          payload: pending,
        }),
      });
      lastSentScoreRef.current = pending;
    }, SCORE_SEND_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [socket, roomId]);

  const sendScore = useCallback((payload: ScorePayload) => {
    pendingScoreRef.current = payload;
  }, []);

  const sendEnd = useCallback(
    (payload: EndPayload) => {
      if (endSentRef.current) return;
      endSentRef.current = true;
      // 점수만 즉시 publish. onEnd는 호출하지 않음 → BE의 GAME_INTERMEDIATE_RANK가 GamePage를 자동 전환.
      // (BE 수정 필요: BlossomSlashHandler.end()에서 finalizeMatch 후 GameEndedEvent를 7초 지연)
      if (socket?.connected && roomId) {
        socket.publish({
          destination: ROOM_DEST(roomId),
          body: JSON.stringify({
            eventType: BLOSSOM_EVENTS.END_MINIGAME,
            payload,
          }),
        });
      } else {
        // DEV: 소켓이 없으면 BE 응답이 오지 않으므로 7초 후 fallback으로 onEnd 호출.
        window.setTimeout(() => onEnd?.(payload.score), 7000);
      }
    },
    [socket, roomId, onEnd],
  );

  const liveRanking: RankingParticipant[] | null = serverRanking
    ? serverRanking.participants.map((entry) => ({
        nickname: entry.nickname,
        score: entry.score,
        floor: entry.floor,
        lastSuccessAt: entry.lastSuccessAt,
        rank: entry.rank,
        isCurrentPlayer: entry.nickname === playerName,
      }))
    : null;

  const handleFinish = useCallback(
    (result: PlumBlossomSlashResult) => {
      // sendEnd가 publish + (DEV에선 7초 fallback onEnd)까지 처리하므로 여기서 직접 onEnd 호출 안 함.
      sendEnd({ score: result.score });
    },
    [sendEnd],
  );

  return (
    <div style={{ width: "100%", height: "100%" }}>
      <PlumBlossomSlashModule
        playerName={playerName}
        gameLoadAt={gameLoadAt}
        liveRanking={liveRanking}
        sendScore={sendScore}
        sendEnd={sendEnd}
        onFinish={handleFinish}
      />
    </div>
  );
}

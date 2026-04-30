import { useCallback, useEffect, useRef, useState } from "react";
import type { Client, IMessage } from "@stomp/stompjs";

import { PlumBlossomSlashModule } from "./components/PlumBlossomSlashModule";
import WaitingForOthers from "../../components/WaitingForOthers";
import {
  useMinigameSync,
  useScheduledFlowStart,
  type MinigameStartCommon,
} from "../../lib/minigameSync";
import type {
  PlumBlossomSlashResult,
  RankingParticipant,
} from "./types";
import type { RankEntry } from "../../types/game";

const ERROR_QUEUE = "/user/queue/errors";
const ROOM_DEST = (roomId: string) => `/app/room/${roomId}`;

type BlossomMatchInfo = MinigameStartCommon;

// BE가 BLOSSOM_START에 표준 필드 보냄을 전제 (strict).
function normalizeBlossomStart(raw: unknown): BlossomMatchInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const matchId = typeof r.matchId === "string" ? r.matchId : null;
  const serverNow = typeof r.serverNow === "number" ? r.serverNow : null;
  const scheduledStartAt =
    typeof r.scheduledStartAt === "number" ? r.scheduledStartAt : null;
  if (matchId == null || serverNow == null || scheduledStartAt == null) {
    return null;
  }
  return { matchId, serverNow, scheduledStartAt };
}

const BLOSSOM_EVENTS = {
  START: "BLOSSOM_START",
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
  // GameModuleProps와 일치 — finalRanking 전달 시 GamePage minigame-result phase에서 게임 자체 ranking 노출.
  onEnd: (score: number, finalRanking?: RankEntry[]) => void;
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
  // handleFinish에서 onEnd로 최신 ranking을 넘기기 위한 ref (deps 안 늘림).
  const serverRankingRef = useRef<BlossomRankingUpdatePayload | null>(null);
  useEffect(() => {
    serverRankingRef.current = serverRanking;
  }, [serverRanking]);

  const pendingScoreRef = useRef<ScorePayload | null>(null);
  const lastSentScoreRef = useRef<ScorePayload | null>(null);
  const endSentRef = useRef(false);

  // 공용 START/JOIN 라이프사이클: buffer consume + 구독 + JOIN publish.
  const matchInfoFromSync = useMinigameSync<BlossomMatchInfo>({
    startEvent: BLOSSOM_EVENTS.START,
    socket,
    roomId,
    normalize: normalizeBlossomStart,
    extraEvents: {
      [BLOSSOM_EVENTS.RANKING_UPDATE]: (payload) =>
        setServerRanking(payload as BlossomRankingUpdatePayload),
    },
  });

  // DEV: 소켓이 없으면 BE의 BLOSSOM_START 응답이 없으므로 mock matchInfo 주입.
  const [devMatchInfo, setDevMatchInfo] = useState<BlossomMatchInfo | null>(
    null,
  );
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (socket?.connected) return;
    if (matchInfoFromSync || devMatchInfo) return;
    const now = Date.now();
    setDevMatchInfo({
      matchId: "dev-blossom",
      serverNow: now,
      scheduledStartAt: now + 2000, // DEV: 빠른 테스트 위해 2초 대기
    });
  }, [socket, matchInfoFromSync, devMatchInfo]);

  const matchInfo = matchInfoFromSync ?? devMatchInfo;

  // scheduledStartAt까지 대기 — 도달 후 게임 모듈 시작.
  const flowStarted = useScheduledFlowStart(matchInfo);

  // 에러 채널 (hook은 에러 큐 안 다룸)
  useEffect(() => {
    if (!socket || !roomId) return;
    const onError = (message: IMessage) => {
      const env = parseEnvelope(message.body);
      if (!env || env.key !== BLOSSOM_EVENTS.ERROR) return;
      const payload = env.payload as
        | { code?: string; message?: string }
        | undefined;
      console.error(
        `[PLUM_BLOSSOM_SLASH] server error ${payload?.code ?? "UNKNOWN"}: ${payload?.message ?? "알 수 없는 오류"}`,
      );
    };
    const subError = socket.subscribe(ERROR_QUEUE, onError);
    return () => subError.unsubscribe();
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
      sendEnd({ score: result.score });
      // GamePage 'minigame-result' 단계 표시용 — 게임 내 최종 ranking 그대로 전달.
      // BE finalizeMatch에서 skip-equals 가드 해제 후 publishRankingUpdate 호출하므로
      // 게임 종료 시점에는 항상 serverRanking이 채워져 있다 (단일 소스, fallback 불필요).
      const finalParticipants = serverRankingRef.current?.participants?.map(
        (entry) => ({
          nickname: entry.nickname,
          rank: entry.rank,
          score: entry.score,
        }),
      );
      onEnd?.(result.score, finalParticipants);
    },
    [sendEnd, onEnd],
  );

  if (!matchInfo || !flowStarted) {
    return (
      <div className="relative w-full h-full">
        <WaitingForOthers />
      </div>
    );
  }

  return (
    <div style={{ width: "100%", height: "100%" }}>
      <PlumBlossomSlashModule
        playerName={playerName}
        gameLoadAt={matchInfo.scheduledStartAt}
        liveRanking={liveRanking}
        sendScore={sendScore}
        sendEnd={sendEnd}
        onFinish={handleFinish}
      />
    </div>
  );
}

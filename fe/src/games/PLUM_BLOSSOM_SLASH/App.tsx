import { useCallback, useEffect, useRef, useState } from "react";
import type { Client, IMessage } from "@stomp/stompjs";

import { PlumBlossomSlashModule } from "./components/PlumBlossomSlashModule";
import WaitingForOthers from "../../components/WaitingForOthers";
import {
  useMinigameSync,
  useScheduledFlowStart,
  useServerClock,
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

// BLOSSOM_FINAL_RANKING (PRIVATE) payload — finalizeMatch에서 모든 참가자가 종료된 뒤
// 각 플레이어에게 1회 발송. participants는 모두 동일한 최종 ranking, rank/score만 받는 사람 기준.
interface BlossomFinalRankingPayload {
  rank: number;
  score: number;
  participants: BlossomRankingParticipant[];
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
  // BLOSSOM_FINAL_RANKING — 모든 참가자 종료 후 BE가 PRIVATE으로 1회 보내는 권위있는 최종 데이터.
  // 도착하면 라이브 ranking 무시하고 이걸로 보드 확정. CARROT_RAID와 동일 패턴.
  const [finalRanking, setFinalRanking] =
    useState<BlossomFinalRankingPayload | null>(null);
  // handleFinish에서 onEnd로 최신 ranking을 넘기기 위한 ref (deps 안 늘림).
  const serverRankingRef = useRef<BlossomRankingUpdatePayload | null>(null);
  useEffect(() => {
    serverRankingRef.current = serverRanking;
  }, [serverRanking]);

  const pendingScoreRef = useRef<ScorePayload | null>(null);
  const lastSentScoreRef = useRef<ScorePayload | null>(null);
  const endSentRef = useRef(false);
  // 자체 ResultCard 7초 노출 후 onEnd → GamePage minigame-result 전환.
  // unmount 시 정리해서 GamePage 재진입 후 잘못된 onEnd 호출 방지.
  const onEndTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (onEndTimerRef.current !== null) {
        window.clearTimeout(onEndTimerRef.current);
        onEndTimerRef.current = null;
      }
    };
  }, []);

  // 공용 START/JOIN 라이프사이클: buffer consume + 구독 + JOIN publish.
  const matchInfoFromSync = useMinigameSync<BlossomMatchInfo>({
    startEvent: BLOSSOM_EVENTS.START,
    socket,
    roomId,
    normalize: normalizeBlossomStart,
    extraEvents: {
      [BLOSSOM_EVENTS.RANKING_UPDATE]: (payload) =>
        setServerRanking(payload as BlossomRankingUpdatePayload),
      [BLOSSOM_EVENTS.FINAL_RANKING]: (payload) =>
        setFinalRanking(payload as BlossomFinalRankingPayload),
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

  // BE serverNow 기반 wall-clock 보정.
  const { getServerTime } = useServerClock(matchInfo);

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
      // 점수만 publish. onEnd 호출은 handleFinish의 7초 setTimeout이 담당 (자체 ResultCard 노출 후).
      if (socket?.connected && roomId) {
        socket.publish({
          destination: ROOM_DEST(roomId),
          body: JSON.stringify({
            eventType: BLOSSOM_EVENTS.END_MINIGAME,
            payload,
          }),
        });
      }
    },
    [socket, roomId],
  );

  // FINAL_RANKING 도착 시 권위있는 최종 데이터로 보드 확정 → live 푸시 무시.
  // 그 전엔 RANKING_UPDATE의 participants를 사용하고, 부분 업데이트로 인한 축소 버그는
  // 하단 hook의 mergeLiveRanking이 닉네임 기준 merge로 보호.
  const liveRanking: RankingParticipant[] | null = finalRanking
    ? finalRanking.participants.map((entry) => ({
        nickname: entry.nickname,
        score: entry.score,
        floor: entry.floor,
        lastSuccessAt: entry.lastSuccessAt,
        rank: entry.rank,
        isCurrentPlayer: entry.nickname === playerName,
      }))
    : serverRanking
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
      // 자체 ResultCard(snapshot.status === "result")가 7초간 노출된 뒤 onEnd 호출.
      // 자체 결과 UI에서 이미 랭킹을 충분히 보여줬으므로 finalRanking은 전달 안 함 →
      // GamePage minigame-result phase 스킵, INTERMEDIATE_RANK 도착 시 곧장 between-games로 진입.
      if (onEndTimerRef.current !== null) return;
      onEndTimerRef.current = window.setTimeout(() => {
        onEndTimerRef.current = null;
        onEnd?.(result.score);
      }, 7000);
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
        getServerTime={getServerTime}
      />
    </div>
  );
}

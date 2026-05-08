import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Client, IMessage } from "@stomp/stompjs";

import { ElementClashGame } from "./ElementClashGame";
import { ElementClashIntro } from "./components/ElementClashIntro";
import { startBgm, stopBgm } from "./lib/audio";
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
import { ELEMENT_EVENTS } from "./socket/types";

const ERROR_QUEUE = "/user/queue/errors";
const ROOM_DEST = (roomId: string) => `/app/room/${roomId}`;

const SCORE_SEND_INTERVAL_MS = 1000;
/**
 * BE의 scheduledStartAt 도달 후 인트로 화면을 추가로 더 보여주는 시간(ms).
 * BE 강제 종료 = scheduledStartAt + GAME_DURATION(60s) + grace(7s) = +67s 이내라
 * 인트로를 5초 미루면 게임 + 인트로 = 5+60 = 65s. grace 2초 내라 안전.
 * 모든 플레이어가 동일하게 보므로 게임 시간 단축은 공정하게 일관됨.
 */
const INTRO_HOLD_MS = 5000;

export interface ElementClashAppProps {
  roomId: string;
  myNickname: string;
  socket: Client;
  onEnd: (score: number) => void;
}

// BE → FE 변환: ISO 문자열은 epoch ms로 정규화. 필수 필드 누락 시 null 반환.
function normalizeElementStart(raw: unknown): StartMinigamePayload | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const matchId = typeof r.matchId === "string" ? r.matchId : null;
  const serverNow = toEpochMs(r.serverNow);
  const scheduledStartAt = toEpochMs(r.scheduledStartAt);
  const seed = typeof r.seed === "number" ? r.seed : null;
  const durationMs = typeof r.durationMs === "number" ? r.durationMs : null;
  if (
    matchId == null ||
    serverNow == null ||
    scheduledStartAt == null ||
    seed == null ||
    durationMs == null
  ) {
    return null;
  }
  return { matchId, serverNow, scheduledStartAt, seed, durationMs };
}

// 컴파일타임 어설션 — StartMinigamePayload가 MinigameStartCommon을 만족하는지.
type _AssertStartIsCommon = StartMinigamePayload extends MinigameStartCommon
  ? true
  : never;
const _assertStartIsCommon: _AssertStartIsCommon = true;
void _assertStartIsCommon;

function parseEnvelope(body: string): { key: string; payload: unknown } | null {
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

export default function ElementClashApp({
  roomId,
  myNickname,
  socket,
  onEnd,
}: ElementClashAppProps) {
  const nickname = myNickname?.trim() || "Me";
  const [liveRanking, setLiveRanking] =
    useState<RankUpdateMinigamePayload | null>(null);
  const [finalRanking, setFinalRanking] = useState<RankMinigamePayload | null>(
    null,
  );

  const pendingScoreRef = useRef<ScoreUpdateMinigamePayload | null>(null);
  const lastSentScoreRef = useRef<ScoreUpdateMinigamePayload | null>(null);
  const endSentRef = useRef(false);

  // 공용 START 라이프사이클: buffer consume + 구독 + START 갱신.
  // RANK_UPDATE / RANK_FINAL는 같은 채널을 타고 오므로 extraEvents에서 분기.
  const matchInfoFromSync = useMinigameSync<StartMinigamePayload>({
    startEvent: ELEMENT_EVENTS.START,
    socket,
    roomId,
    normalize: normalizeElementStart,
    extraEvents: {
      [ELEMENT_EVENTS.RANK_UPDATE]: (payload) =>
        setLiveRanking(payload as RankUpdateMinigamePayload),
      [ELEMENT_EVENTS.RANK_FINAL]: (payload) =>
        setFinalRanking(payload as RankMinigamePayload),
    },
  });

  // DEV: 소켓이 없으면 BE의 ELEMENT_START 응답이 없으므로 mock matchInfo를 주입.
  const [devMatchInfo, setDevMatchInfo] = useState<StartMinigamePayload | null>(
    null,
  );
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (socket?.connected) return;
    if (matchInfoFromSync || devMatchInfo) return;

    const READY_MS = 2_000;
    const now = Date.now();
    setDevMatchInfo({
      matchId: "dev-match",
      serverNow: now,
      scheduledStartAt: now + READY_MS,
      seed: 42,
      durationMs: 60_000,
    });
  }, [socket, matchInfoFromSync, devMatchInfo]);

  const rawMatchInfo = matchInfoFromSync ?? devMatchInfo;

  // BE scheduledStartAt에 INTRO_HOLD_MS를 더해 인트로 시간 확보.
  // 인트로 카운트다운, useScheduledFlowStart, ElementClashGame 모두 이 effective 시각 사용.
  const matchInfo = useMemo<StartMinigamePayload | null>(
    () =>
      rawMatchInfo
        ? {
            ...rawMatchInfo,
            scheduledStartAt: rawMatchInfo.scheduledStartAt + INTRO_HOLD_MS,
          }
        : null,
    [rawMatchInfo],
  );

  // 미뤄진 scheduledStartAt까지 대기 — 모든 클라이언트 동시 시작 보장.
  const flowStarted = useScheduledFlowStart(matchInfo);

  // BE 시계 기준 wall-clock 보정 — 게임/인트로 카운트다운에 사용.
  // 클라 PC 시계가 BE와 어긋나도 모든 플레이어가 같은 BE 시각으로 동기화됨.
  const { getServerTime } = useServerClock(matchInfo);

  // BGM 라이프사이클 — matchInfo 도착(인트로 시점)부터 게임 모듈 unmount까지 재생.
  // matchId 기준으로 한 번만 시작/정지하도록 deps 고정.
  useEffect(() => {
    if (!matchInfo?.matchId) return;
    startBgm();
    return () => stopBgm();
  }, [matchInfo?.matchId]);

  // 에러 전용 구독.
  useEffect(() => {
    if (!socket || !roomId) return;
    const onError = (message: IMessage) => {
      const env = parseEnvelope(message.body);
      if (!env || env.key !== ELEMENT_EVENTS.ERROR) return;
      const payload = env.payload as
        | { code?: string; message?: string }
        | undefined;
      console.error(
        `[ELEMENT_CLASH] server error ${payload?.code ?? "UNKNOWN"}: ${payload?.message ?? "알 수 없는 오류"}`,
      );
    };
    const sub = socket.subscribe(ERROR_QUEUE, onError);
    return () => sub.unsubscribe();
  }, [socket, roomId]);

  // Throttled score broadcasting (1s, skip when unchanged) — CARROT 패턴 그대로.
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
          eventType: ELEMENT_EVENTS.SCORE_UPDATE,
          payload: pending,
        }),
      });
      lastSentScoreRef.current = pending;
    }, SCORE_SEND_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [socket, roomId]);

  const handleScoreChange = useCallback((score: number, combo: number) => {
    pendingScoreRef.current = {
      score,
      combo,
      sentAt: new Date().toISOString(),
    };
  }, []);

  const sendEnd = useCallback(
    (finalScore: number) => {
      if (endSentRef.current) return;
      endSentRef.current = true;
      const payload: EndMinigamePayload = { score: finalScore };
      // BE가 ELEMENT_END_MINIGAME 받으면 finalizeMatch → ELEMENT_FINAL_RANKING(PRIVATE) 발송 →
      // FE finalRanking state 갱신. 이후 BE가 7s 후 GAME_INTERMEDIATE_RANK 발송 → GamePage가
      // between-games로 전환하며 게임 모듈 unmount.
      if (socket?.connected && roomId) {
        socket.publish({
          destination: ROOM_DEST(roomId),
          body: JSON.stringify({
            eventType: ELEMENT_EVENTS.END,
            payload,
          }),
        });
      } else {
        // DEV: 소켓이 없으면 BE 응답이 없으므로 7초 후 fallback으로 onEnd 호출.
        window.setTimeout(() => onEnd?.(finalScore), 7000);
      }
    },
    [socket, roomId, onEnd],
  );

  // matchInfo 미수신 또는 scheduledStartAt 도달 전: 인트로 화면(룰 + 카운트다운).
  if (!matchInfo || !flowStarted) {
    return (
      <div className="relative w-full h-full">
        <ElementClashIntro
          matchInfo={matchInfo}
          getServerTime={getServerTime}
        />
      </div>
    );
  }

  return (
    <ElementClashGame
      seed={matchInfo.seed}
      scheduledStartAt={matchInfo.scheduledStartAt}
      myNickname={nickname}
      liveRanking={liveRanking}
      finalRanking={finalRanking}
      onScoreChange={handleScoreChange}
      onEnd={sendEnd}
      getServerTime={getServerTime}
    />
  );
}

import { useEffect, useRef, useState } from "react";
import type { Client, IMessage } from "@stomp/stompjs";
import { useRoomStore } from "../store/roomStore";

// ────────────────────────────────────────────────────────────────────────────
// 미니게임 START 이벤트 공통 스키마.
// 모든 게임의 BE START payload는 최소 이 3필드를 포함해야 한다 (다른 필드명을 쓰면
// 각 게임의 normalize 함수에서 변환해 채운다).
// ────────────────────────────────────────────────────────────────────────────

export interface MinigameStartCommon {
  /** 매치 식별자 */
  matchId: string;
  /** 서버 송신 시각 (epoch ms) — 클럭 스큐 측정용. */
  serverNow: number;
  /** 게임플레이가 실제로 시작되는 절대시각 (epoch ms) */
  scheduledStartAt: number;
}

// ────────────────────────────────────────────────────────────────────────────
// useScheduledFlowStart — matchInfo의 scheduledStartAt까지 대기 후 "started=true" 전환.
// 각 게임 App에서 시작 전엔 <WaitingForOthers />, 후엔 자기 시퀀스 렌더링.
//
// matchInfo.matchId가 바뀌면 (새 매치) 다시 대기 → 시작 사이클.
// ────────────────────────────────────────────────────────────────────────────

export function useScheduledFlowStart(
  match: MinigameStartCommon | null,
): boolean {
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!match) {
      setStarted(false);
      return;
    }
    const remaining = match.scheduledStartAt - Date.now();
    if (remaining <= 0) {
      setStarted(true);
      return;
    }
    setStarted(false);
    const t = window.setTimeout(() => setStarted(true), remaining);
    return () => window.clearTimeout(t);
  }, [match?.matchId, match?.scheduledStartAt]);

  return started;
}

// ────────────────────────────────────────────────────────────────────────────
// useMinigameSync — 게임 모듈 mount 시점의 표준 라이프사이클을 캡슐화.
//
// 역할:
//   1. mount 시 useSocketLifecycle이 buffer해둔 START 페이로드를 consume → 즉시 matchInfo 세팅.
//      (BROADCAST 시점에 게임 모듈이 아직 mount 전이어서 유실되는 race 차단)
//   2. /topic/room/{roomId} + /user/queue/private 구독 → 후속 START 갱신을 받음.
//   3. cleanup 시 두 구독 모두 해제.
//
// READY/JOIN publish는 하지 않음. BE는 자체 schedule(scheduledStartAt 절대시각)로 broadcast하고
// 클라이언트는 그 시각까지 대기 후 시작. 늦은 클라이언트는 catch-up.
//
// 게임별 BE payload 필드명이 다르므로 normalize 함수를 받아 MinigameStartCommon으로 변환.
// extraEvents에 추가 이벤트 타입 핸들러를 넘기면 같은 구독 채널에서 일괄 처리.
// ────────────────────────────────────────────────────────────────────────────

const ROOM_TOPIC = (roomId: string) => `/topic/room/${roomId}`;
const PRIVATE_QUEUE = "/user/queue/private";

interface UseMinigameSyncOpts<T extends MinigameStartCommon> {
  /** START 이벤트 타입 (예: "CARROT_START") */
  startEvent: string;
  socket: Client | null;
  roomId: string;
  /**
   * BE가 보낸 raw payload를 MinigameStartCommon-호환 객체로 변환.
   * 변환 실패(필수 필드 누락 등) 시 null 반환.
   */
  normalize: (rawPayload: unknown) => T | null;
  /** START 외 추가로 처리할 이벤트들. */
  extraEvents?: Record<string, (payload: unknown) => void>;
}

export function useMinigameSync<T extends MinigameStartCommon>(
  opts: UseMinigameSyncOpts<T>,
): T | null {
  const { startEvent, socket, roomId } = opts;
  const [matchInfo, setMatchInfo] = useState<T | null>(null);

  // normalize / extraEvents는 매 렌더마다 새 함수일 수 있어 ref로 안정화.
  const optsRef = useRef(opts);
  optsRef.current = opts;

  useEffect(() => {
    if (!socket || !roomId) return;

    // 1. roomStore 버퍼 consume (mount 전 broadcast 유실 방지)
    const buffered = useRoomStore.getState().consumeGameStart(startEvent);
    if (buffered) {
      const normalized = optsRef.current.normalize(buffered);
      if (normalized) setMatchInfo(normalized);
    }

    // 2. 구독
    const onMsg = (m: IMessage) => {
      try {
        const env = JSON.parse(m.body) as {
          eventType?: string;
          type?: string;
          payload?: unknown;
        };
        const key = env.eventType ?? env.type;
        if (!key) return;
        if (key === startEvent) {
          const normalized = optsRef.current.normalize(env.payload);
          if (normalized) setMatchInfo(normalized);
          return;
        }
        const handler = optsRef.current.extraEvents?.[key];
        if (handler) handler(env.payload);
      } catch {
        // ignore parse errors
      }
    };

    const subRoom = socket.subscribe(ROOM_TOPIC(roomId), onMsg);
    const subPriv = socket.subscribe(PRIVATE_QUEUE, onMsg);

    return () => {
      subRoom.unsubscribe();
      subPriv.unsubscribe();
    };
  }, [socket, roomId, startEvent]);

  return matchInfo;
}

// ────────────────────────────────────────────────────────────────────────────
// 게임별 BE payload → MinigameStartCommon 변환 헬퍼.
// ISO 문자열 / epoch ms 어느 쪽이든 받아 epoch ms로 통일.
// ────────────────────────────────────────────────────────────────────────────

export function toEpochMs(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const ms = Date.parse(v);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

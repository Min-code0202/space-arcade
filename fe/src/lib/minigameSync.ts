import { useCallback, useEffect, useRef, useState } from "react";
import type { Client, IMessage } from "@stomp/stompjs";
import { useRoomStore } from "../store/roomStore";
import { getServerClockOffset, isServerClockInitialized, recordServerNow } from "./serverClock";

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
    // 글로벌 offset(메시지 수신 시점 캡처) 우선 — chunk lazy load 지연이 빠진 정확한 값.
    // 미초기화 시에만 match.serverNow로 fallback (chunk 지연 섞일 수 있음).
    const offset = isServerClockInitialized()
      ? getServerClockOffset()
      : match.serverNow - Date.now();
    const serverNowEstimate = Date.now() + offset;
    const remaining = match.scheduledStartAt - serverNowEstimate;
    if (remaining <= 0) {
      setStarted(true);
      return;
    }
    setStarted(false);
    const t = window.setTimeout(() => setStarted(true), remaining);
    return () => window.clearTimeout(t);
  }, [match?.matchId, match?.scheduledStartAt, match?.serverNow]);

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

// ────────────────────────────────────────────────────────────────────────────
// sessionStorage 캐시 — 새로고침 시 BE 응답 도착 전에 이전 matchInfo 즉시 hydrate.
//
// 효과: 마운트 직후 timer가 cached 값으로 바로 ticking 시작. BE TYPING_START가
// ~6s 뒤에 도착해도 사용자 체감은 "loading → 20" jump 없이 "27 → 26 → 25 → ... → 21"
// smooth countdown. 절대 잔여 시간은 BE-authoritative 모델이라 동일하지만 시각적 단절 제거.
//
// 키 = mg:{roomId}:{startEvent} — 방+게임 단위. matchId는 처음엔 모르므로 키 미포함.
// 만료: MAX_AGE_MS (~2분) 초과 시 stale로 무시 — 매치 길이 + 여유.
// ────────────────────────────────────────────────────────────────────────────

const CACHE_MAX_AGE_MS = 120_000;

interface CachedMatchInfo<T> {
  /** 저장 시점 BE clock에서 보정된 matchInfo (serverNow는 그 시점 BE 시각). */
  matchInfo: T;
  /** 저장 시점 FE Date.now() — 복원 시 경과 시간만큼 serverNow를 advance. */
  savedAtFe: number;
}

function cacheKey(roomId: string, startEvent: string): string {
  return `mg:${roomId}:${startEvent}`;
}

function readMatchCache<T extends MinigameStartCommon>(
  roomId: string,
  startEvent: string,
): T | null {
  try {
    const raw = sessionStorage.getItem(cacheKey(roomId, startEvent));
    if (!raw) return null;
    const entry = JSON.parse(raw) as CachedMatchInfo<T>;
    if (
      !entry ||
      typeof entry.savedAtFe !== "number" ||
      !entry.matchInfo ||
      typeof entry.matchInfo.serverNow !== "number"
    ) {
      return null;
    }
    const ageMs = Date.now() - entry.savedAtFe;
    if (ageMs < 0 || ageMs > CACHE_MAX_AGE_MS) return null;
    // 캐시된 serverNow는 저장 시점 BE 시각 — 그동안 흐른 FE 시간만큼 advance해 추정.
    // (FE/BE 둘 다 wall clock 기반이라 동일 속도로 흐름)
    const adjustedServerNow = entry.matchInfo.serverNow + ageMs;
    return { ...entry.matchInfo, serverNow: adjustedServerNow };
  } catch {
    return null;
  }
}

function writeMatchCache<T extends MinigameStartCommon>(
  roomId: string,
  startEvent: string,
  matchInfo: T,
): void {
  try {
    const entry: CachedMatchInfo<T> = {
      matchInfo,
      savedAtFe: Date.now(),
    };
    sessionStorage.setItem(cacheKey(roomId, startEvent), JSON.stringify(entry));
  } catch {
    // sessionStorage quota / disabled — 캐싱 실패해도 BE 응답은 정상이므로 silent.
  }
}

export function useMinigameSync<T extends MinigameStartCommon>(
  opts: UseMinigameSyncOpts<T>,
): T | null {
  const { startEvent, socket, roomId } = opts;

  // 새로고침 즉시 hydrate — sessionStorage에 이전 START가 살아 있으면 BE 응답 기다리지 않고
  // matchInfo 바로 채워 timer ticking 시작. 곧이어 도착하는 BE TYPING_START가 권위 값으로 덮어씀.
  const [matchInfo, setMatchInfo] = useState<T | null>(() =>
    roomId ? readMatchCache<T>(roomId, startEvent) : null,
  );

  // normalize / extraEvents는 매 렌더마다 새 함수일 수 있어 ref로 안정화.
  const optsRef = useRef(opts);
  optsRef.current = opts;

  // matchInfo 갱신 시 캐시도 동기화 — 새로고침 시 가장 최근 매치 정보 복원 가능.
  useEffect(() => {
    if (!matchInfo || !roomId) return;
    writeMatchCache(roomId, startEvent, matchInfo);
  }, [matchInfo, roomId, startEvent]);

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

// ────────────────────────────────────────────────────────────────────────────
// useServerClock — BE serverNow 기반 wall-clock 보정.
//
// 배경: 클라 PC 시계가 BE와 ±N초 어긋나면 Date.now() vs scheduledStartAt 비교가
// 모든 클라이언트마다 다른 시각을 가리킴 → 시작/종료 시점 desync.
//
// 동작: matchInfo 도착 시 한 번 (serverNow - Date.now())를 offset으로 저장.
// 그 후 getServerTime() = Date.now() + offset 으로 모든 wall-clock 비교에 사용하면
// 모든 클라이언트가 동일한 BE 시각 기준으로 동작.
//
// 정확도: 네트워크 latency δ(보통 50-200ms)만큼 offset이 작게 추정되지만,
// 모든 클라이언트가 비슷한 δ를 가지므로 클라이언트 간 desync는 ±100ms 이내로 수렴.
// ────────────────────────────────────────────────────────────────────────────

export interface ServerClock {
  /** matchInfo 도착 시점에 결정된 (serverNow - Date.now()). 음수면 FE 시계가 빠름. */
  offsetMs: number;
  /** 현재 BE 절대시각 추정값 (epoch ms). */
  getServerTime: () => number;
}

export function useServerClock(
  match: MinigameStartCommon | null,
): ServerClock {
  // 글로벌 offset 우선 — STOMP 메시지 도착 즉시 캡처되어 chunk lazy load 지연이 빠짐.
  // 글로벌 offset이 없거나 match가 더 최신이면 fallback으로 match.serverNow 사용.
  // (단 match.serverNow는 chunk 지연이 섞여 있을 수 있어 정확도 낮음)
  const offsetRef = useRef(getServerClockOffset());
  const seenServerNowRef = useRef<number | null>(null);

  if (match && seenServerNowRef.current !== match.serverNow) {
    // 글로벌이 캡처된 적 있으면 그 값을 신뢰. 아직이면 match.serverNow로 fallback.
    if (isServerClockInitialized()) {
      offsetRef.current = getServerClockOffset();
    } else {
      offsetRef.current = match.serverNow - Date.now();
    }
    seenServerNowRef.current = match.serverNow;
  }

  const getServerTime = useCallback(
    () => Date.now() + offsetRef.current,
    [],
  );

  // 안정적인 ServerClock 객체 — 매 렌더 동일 reference.
  const clockRef = useRef<ServerClock>({
    offsetMs: 0,
    getServerTime,
  });
  clockRef.current.offsetMs = offsetRef.current;
  clockRef.current.getServerTime = getServerTime;
  return clockRef.current;
}

// ────────────────────────────────────────────────────────────────────────────
// useGameEndSync — BE의 게임 종료 broadcast를 단일 진실로 받아 FE 전환 강제.
//
// 사용 예:
//   useGameEndSync({
//     socket, roomId,
//     endEventTypes: ["BULLET_DODGE_END", "GAME_END"],
//     onForceEnd: (payload) => {  setEnded(true);  showResult(payload); }
//   });
//
// FE는 자체 timer로 종료 판단해도 BE *_END / GAME_END 도착 전까지는 결과 phase로
// 진입하지 않고 "결과 대기" 상태 유지. 도착 즉시 onForceEnd로 강제 전환.
//
// 모든 게임에서 RoomScheduler timeout이 안전망으로 보장되므로 BE는 반드시 종료
// broadcast를 보내고, FE는 그것만 신뢰하면 라운드 종료 시각이 모든 클라 동일.
// ────────────────────────────────────────────────────────────────────────────

interface UseGameEndSyncOpts {
  socket: Client | null;
  roomId: string;
  /** 매치 종료를 알리는 이벤트 타입들 (예: "BULLET_DODGE_END", "GAME_END"). */
  endEventTypes: readonly string[];
  /** 종료 신호 수신 시 호출. payload는 BE가 보낸 envelope.payload 그대로. */
  onForceEnd: (payload: unknown, eventType: string) => void;
}

export function useGameEndSync(opts: UseGameEndSyncOpts): void {
  const { socket, roomId, endEventTypes } = opts;
  const onForceEndRef = useRef(opts.onForceEnd);
  onForceEndRef.current = opts.onForceEnd;

  // endEventTypes 배열 자체가 매 렌더 새 reference여도 효과 재구독되지 않게 ref로 안정화.
  const endTypesRef = useRef(endEventTypes);
  endTypesRef.current = endEventTypes;

  useEffect(() => {
    if (!socket || !roomId) return;
    const handle = (m: IMessage) => {
      try {
        const env = JSON.parse(m.body) as {
          eventType?: string;
          type?: string;
          payload?: unknown;
        };
        const key = env.eventType ?? env.type;
        if (!key) return;
        if (endTypesRef.current.includes(key)) {
          onForceEndRef.current(env.payload, key);
        }
      } catch {
        // ignore parse errors
      }
    };

    const subRoom = socket.subscribe(ROOM_TOPIC(roomId), handle);
    const subPriv = socket.subscribe(PRIVATE_QUEUE, handle);
    return () => {
      subRoom.unsubscribe();
      subPriv.unsubscribe();
    };
  }, [socket, roomId]);
}

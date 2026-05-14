import type { Client } from "@stomp/stompjs";
import { createSocketClient } from "./socket";
import { dispatchRoomEvent } from "./roomEvents";
import { recordServerNow, recordServerNowWithRtt } from "./serverClock";
import { useRoomStore } from "../store/roomStore";
import { useUserStore } from "../store/userStore";
import { useSocketStore } from "../store/socketStore";
import { useToastStore } from "../store/toastStore";
import type {
  SocketEvent,
  RoomSyncPayload,
  RoomJoinPayload,
  RoomLeavePayload,
  GameLoadPayload,
} from "../types/game";

/**
 * 메시지 envelope에서 BE serverNow를 뽑아 글로벌 clock offset에 즉시 반영.
 * chunk lazy load / 컴포넌트 mount 이전 단계에서 호출되어야 의미 있음 — STOMP 핸들러가
 * 적격. payload 형태가 게임마다 달라(top-level vs 중첩) 보수적으로 모두 시도.
 */
function captureServerNow(env: { payload?: unknown }): void {
  const p = env.payload;
  if (!p || typeof p !== "object") return;
  const obj = p as Record<string, unknown>;
  const sn = obj.serverNow;
  if (typeof sn === "number" && Number.isFinite(sn)) {
    recordServerNow(sn);
    return;
  }
  // CARROT 등 일부 게임은 ISO string으로 보냄
  if (typeof sn === "string") {
    const ms = Date.parse(sn);
    if (Number.isFinite(ms)) recordServerNow(ms);
  }
}

/**
 * STOMP 부트 진입점 — main.tsx 부트 시점과 useSocketLifecycle useEffect 양쪽에서 호출.
 *
 * 새로고침 후 ROOM_RESYNC 응답까지의 지연(통상 4~7s)을 줄이기 위해 React 마운트 이전에
 * WS handshake를 먼저 시작한다. 게임 진행 중 새로고침 시 timer가 7초가량 빠진 채로
 * 표시되던 문제가 그만큼 완화됨.
 *
 * 멱등 — 이미 활성화된 client가 있으면 그대로 반환. 동일 (token, roomId) 조합에서는
 * 재호출해도 새 connect를 만들지 않는다.
 */
let bootedRoomId: string | null = null;
let bootedClient: Client | null = null;
let clockSyncIntervalId: number | null = null;
let clockSyncSubscription: { unsubscribe: () => void } | null = null;
// PING 송신 시각 보관 — 응답에 echo된 clientTime으로 매칭해 RTT 계산.
const pendingPings = new Map<number, number>();

const CLOCK_SYNC_USER_DEST = "/user/queue/clock";
const CLOCK_SYNC_APP_DEST = "/app/clock/ping";
const CLOCK_SYNC_INTERVAL_MS = 30_000;
const CLOCK_SYNC_BURST_COUNT = 5;
const CLOCK_SYNC_BURST_GAP_MS = 200;

interface ClockPongPayload {
  clientTime: number;
  serverTime: number;
}

/**
 * NTP 스타일 시계 동기화.
 * - connect 직후 5회 burst (200ms 간격) → best-of-N으로 RTT outlier 회피.
 * - 그 후 30s 주기로 단발 PING → 시계 drift 보정.
 *
 * recordServerNowWithRtt가 매 PONG마다 호출됨. 첫 측정값으로 즉시 정확해지고,
 * 이후 측정은 drift만큼만 미세 조정.
 */
function startClockSync(client: Client): void {
  // 이전 sync 정리 (재연결 케이스)
  if (clockSyncIntervalId !== null) {
    window.clearInterval(clockSyncIntervalId);
    clockSyncIntervalId = null;
  }
  if (clockSyncSubscription) {
    try { clockSyncSubscription.unsubscribe(); } catch { /* ignore */ }
    clockSyncSubscription = null;
  }
  pendingPings.clear();

  // PONG 구독 — clientTime echo로 보낸 PING 매칭.
  clockSyncSubscription = client.subscribe(CLOCK_SYNC_USER_DEST, (msg) => {
    const t3 = Date.now();
    let payload: ClockPongPayload | null = null;
    try {
      payload = JSON.parse(msg.body) as ClockPongPayload;
    } catch {
      return;
    }
    if (!payload || typeof payload.clientTime !== "number" || typeof payload.serverTime !== "number") {
      return;
    }
    const t0 = pendingPings.get(payload.clientTime);
    if (t0 === undefined) return; // unknown PING (timeout으로 정리됨)
    pendingPings.delete(payload.clientTime);
    recordServerNowWithRtt(payload.serverTime, t0, t3);
  });

  const sendPing = () => {
    if (!client.connected) return;
    const t0 = Date.now();
    pendingPings.set(t0, t0);
    // 미응답 PING은 30s 후 정리 (메모리 누수 방지)
    window.setTimeout(() => pendingPings.delete(t0), 30_000);
    try {
      client.publish({
        destination: CLOCK_SYNC_APP_DEST,
        body: JSON.stringify({ clientTime: t0 }),
      });
    } catch {
      pendingPings.delete(t0);
    }
  };

  // Burst — 빠른 시간에 여러 번 측정 (네트워크 일시 jitter 회피).
  for (let i = 0; i < CLOCK_SYNC_BURST_COUNT; i++) {
    window.setTimeout(sendPing, i * CLOCK_SYNC_BURST_GAP_MS);
  }

  // 주기적 재동기화 — 시계 drift 보정 (특히 모바일 절전모드 후).
  clockSyncIntervalId = window.setInterval(sendPing, CLOCK_SYNC_INTERVAL_MS);
}

const IN_GAME_URL_RE = /^\/rooms\/([^/]+)\/(?:game|result)$/;

/**
 * @returns 활성/활성예정 client. token·roomId 누락이면 null.
 */
export function startSocket(token: string, roomId: string): Client | null {
  if (!token || !roomId) return null;
  if (bootedClient && bootedRoomId === roomId) {
    return bootedClient;
  }
  // roomId가 바뀌었으면 기존 client는 유효하지 않음 — 정리 후 재생성
  if (bootedClient && bootedRoomId !== roomId) {
    try {
      bootedClient.deactivate();
    } catch {
      // ignore
    }
    bootedClient = null;
  }

  const client = createSocketClient(token);
  bootedClient = client;
  bootedRoomId = roomId;
  useSocketStore.getState().setClient(client);

  client.onConnect = () => {
    useSocketStore.getState().setConnected(true);

    // NTP 스타일 시계 동기화 — connect 직후 burst (5회) + 30s 주기 재동기화.
    // 메시지 broadcast의 serverNow는 편도 latency만큼 편향됨 → 회선 차이 큰 사용자 간
    // scheduledStartAt 점화 시점 어긋남. RTT 보정으로 ±수십ms 이내 정렬.
    startClockSync(client);

    // private 채널: ROOM_SYNC 응답, HOST_DELEGATE, ROOM_RESYNC 흐름의 GAME_LOAD/*_START 등.
    client.subscribe("/user/queue/private", (msg) => {
      try {
        const event = JSON.parse(msg.body) as SocketEvent;
        // 메시지 도착 즉시 BE clock offset 반영 — chunk lazy load 지연 영향 차단.
        captureServerNow(event);
        if (event.eventType === "ROOM_SYNC") {
          const payload = event.payload as RoomSyncPayload;
          const myNickname = useUserStore.getState().nickname;
          const store = useRoomStore.getState();
          // 딥링크/새로고침 직진입 케이스 — title/gameCount/isHost 비어 있을 수 있어 권위(authoritative)값 덮어씀.
          store.setRoom(roomId, payload.title, payload.gameCount);
          store.setInvitePin(
            payload.invitePin != null && payload.invitePin !== ""
              ? payload.invitePin
              : null,
          );
          store.setParticipants(
            payload.participantNicknames.map((nickname) => ({ nickname })),
          );
          store.setIsHost(payload.hostNickname === myNickname);
        }
        if (event.eventType === "HOST_DELEGATE") {
          // 게임 진행 중엔 위임 무시 — 게임 종료 시 방이 어차피 폭파되어 호스트 권한이 의미 없음.
          if (!window.location.pathname.endsWith("/game")) {
            useRoomStore.getState().setIsHost(true);
            useToastStore
              .getState()
              .push("info", "기존 방장이 퇴장하여 방장이 되었습니다.");
          }
        }
        if (event.eventType === "GAME_LOAD") {
          useRoomStore
            .getState()
            .setCurrentGameLoad(event.payload as GameLoadPayload);
        }
        // *_START PRIVATE 재발행 — 게임 모듈이 아직 mount 전이면 buffer에 쌓고
        // mount 후 useMinigameSync가 consumeGameStart로 가져감.
        if (
          event.eventType !== "GAME_START" &&
          event.eventType.endsWith("_START")
        ) {
          useRoomStore
            .getState()
            .bufferGameStart(event.eventType, event.payload);
        }
      } catch {
        console.error("[private parse error]", msg.body);
      }
    });

    client.subscribe(`/topic/room/${roomId}`, (msg) => {
      try {
        const event = JSON.parse(msg.body) as SocketEvent;
        // 메시지 도착 즉시 BE clock offset 반영 — chunk lazy load 지연 영향 차단.
        captureServerNow(event);
        if (event.eventType === "GAME_LOAD") {
          useRoomStore
            .getState()
            .setCurrentGameLoad(event.payload as GameLoadPayload);
        }

        if (
          event.eventType !== "GAME_START" &&
          event.eventType.endsWith("_START")
        ) {
          useRoomStore
            .getState()
            .bufferGameStart(event.eventType, event.payload);
        }
        if (event.eventType === "ROOM_JOIN") {
          const { nickname } = event.payload as RoomJoinPayload;
          const current = useRoomStore.getState().participants;
          // ROOM_SYNC + ROOM_JOIN race — 중복 추가 방지
          if (!current.some((p) => p.nickname === nickname)) {
            useRoomStore
              .getState()
              .setParticipants([...current, { nickname }]);
          }
        }
        if (event.eventType === "ROOM_LEAVE") {
          const { leftNickname } = event.payload as RoomLeavePayload;
          const current = useRoomStore.getState().participants;
          useRoomStore
            .getState()
            .setParticipants(
              current.filter((p) => p.nickname !== leftNickname),
            );
        }
        dispatchRoomEvent(event);
      } catch {
        console.error("[global room event parse error]", msg.body);
      }
    });

    client.subscribe("/user/queue/errors", (msg) => {
      let message = msg.body || "서버 오류가 발생했습니다.";
      try {
        const body = JSON.parse(msg.body);
        message = body?.message ?? body?.error ?? message;
      } catch {
        // leave body as-is
      }
      useToastStore.getState().push("error", message);
    });

    // 방 입장 직후 현재 방 상태 요청
    client.publish({
      destination: `/app/room/${roomId}`,
      body: JSON.stringify({ eventType: "ROOM_SYNC", payload: {} }),
    });

    // 새로고침/재접속 — 진행 중 게임이면 GAME_LOAD + 게임별 START PRIVATE 재발행.
    // 부트 단계에서 client.activate 직후 publish — React mount 전에 BE에 도달하므로
    // mount 시점엔 이미 START 페이로드가 buffer에 적재되어 있어 timer 7s 드롭이 그만큼 줄어듬.
    client.publish({
      destination: `/app/room/${roomId}`,
      body: JSON.stringify({ eventType: "ROOM_RESYNC", payload: {} }),
    });
  };

  client.activate();
  return client;
}

export function teardownSocket(): void {
  if (!bootedClient) return;
  if (clockSyncIntervalId !== null) {
    window.clearInterval(clockSyncIntervalId);
    clockSyncIntervalId = null;
  }
  if (clockSyncSubscription) {
    try { clockSyncSubscription.unsubscribe(); } catch { /* ignore */ }
    clockSyncSubscription = null;
  }
  pendingPings.clear();
  try {
    bootedClient.deactivate();
  } catch {
    // ignore
  }
  bootedClient = null;
  bootedRoomId = null;
  useSocketStore.getState().disconnect();
}

/**
 * main.tsx 부트 시점 호출 — React 마운트 이전. URL + localStorage에서 token/roomId를
 * 직접 읽어 가능한 가장 빠른 시점에 STOMP activate 시작.
 *
 * 진행 중 게임 URL이 아니거나 token이 없으면 no-op.
 */
export function tryEarlyBootSocket(): void {
  if (import.meta.env.DEV) return; // dev는 useSocketLifecycle도 skip

  const match = window.location.pathname.match(IN_GAME_URL_RE);
  if (!match) return;
  const roomId = match[1];

  // zustand persist 키 'user' — { state: { nickname, token }, version: 0 }
  let token: string | null = null;
  try {
    const raw = localStorage.getItem("user");
    if (raw) {
      const parsed = JSON.parse(raw) as { state?: { token?: string } };
      token = parsed.state?.token ?? null;
    }
  } catch {
    return;
  }
  if (!token) return;

  // useSocketLifecycle은 roomStore.roomId가 채워져야 활성화 — placeholder 주입 (URL 기반)
  // useSocketLifecycle 안에서 동일 roomId면 startSocket이 멱등이라 무해.
  if (useRoomStore.getState().roomId !== roomId) {
    useRoomStore.getState().setRoom(roomId, "", 0);
  }

  startSocket(token, roomId);
}

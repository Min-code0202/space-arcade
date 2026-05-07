import { useEffect } from "react";
import { useUserStore } from "../store/userStore";
import { useRoomStore } from "../store/roomStore";
import { useSocketStore } from "../store/socketStore";
import { useToastStore } from "../store/toastStore";
import { createSocketClient } from "../lib/socket";
import { dispatchRoomEvent } from "../lib/roomEvents";
import type {
  SocketEvent,
  RoomSyncPayload,
  RoomJoinPayload,
  RoomLeavePayload,
  GameLoadPayload,
} from "../types/game";

export function useSocketLifecycle() {
  const token = useUserStore((s) => s.token);
  const roomId = useRoomStore((s) => s.roomId);

  useEffect(() => {
    if (import.meta.env.DEV) return;
    if (!token || !roomId) return;

    const client = createSocketClient(token);
    useSocketStore.getState().setClient(client);

    client.onConnect = () => {
      useSocketStore.getState().setConnected(true);

      // private 채널: ROOM_SYNC 응답, HOST_DELEGATE 등
      client.subscribe("/user/queue/private", (msg) => {
        try {
          const event = JSON.parse(msg.body) as SocketEvent;
          if (event.eventType === "ROOM_SYNC") {
            const payload = event.payload as RoomSyncPayload;
            const myNickname = useUserStore.getState().nickname;
            const store = useRoomStore.getState();
            // 딥링크로 진입한 경우 RoomListPage에서 채워야 할 title/gameCount/isHost가 비어 있을 수 있다.
            // ROOM_SYNC가 권위(authoritative) 데이터이므로 항상 덮어씀.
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
        } catch {
          console.error("[private parse error]", msg.body);
        }
      });

      client.subscribe(`/topic/room/${roomId}`, (msg) => {
        try {
          const event = JSON.parse(msg.body) as SocketEvent;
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
            // ROOM_SYNC와 ROOM_JOIN이 겹쳐 도착할 수 있어 중복 추가 방지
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

      // error 채널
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

      // 방 입장 직후 현재 방 상태 요청 (참가자 목록 등 hydrate)
      client.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({ eventType: "ROOM_SYNC", payload: {} }),
      });
    };

    client.activate();

    return () => {
      client.deactivate();
      useSocketStore.getState().disconnect();
    };
  }, [token, roomId]);
}

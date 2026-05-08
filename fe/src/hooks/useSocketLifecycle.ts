import { useEffect } from "react";
import { useUserStore } from "../store/userStore";
import { useRoomStore } from "../store/roomStore";
import { startSocket, teardownSocket } from "../lib/socketBoot";

/**
 * 방 단위 STOMP 라이프사이클. token/roomId가 채워지면 client를 활성화하고,
 * 비워지거나 변경되면 정리한다.
 *
 * 실제 connect/subscribe/publish 로직은 socketBoot.startSocket이 담당한다.
 * main.tsx의 tryEarlyBootSocket이 React 마운트 이전에 같은 함수를 호출하므로,
 * 새로고침으로 곧장 게임 화면으로 진입하는 경우엔 이 useEffect가 fire될 즈음에는
 * 이미 활성화된 client를 startSocket이 그대로 반환(멱등). 새 connect 만들지 않음.
 */
export function useSocketLifecycle() {
  const token = useUserStore((s) => s.token);
  const roomId = useRoomStore((s) => s.roomId);

  useEffect(() => {
    if (import.meta.env.DEV) return;
    if (!token || !roomId) return;

    startSocket(token, roomId);

    return () => {
      teardownSocket();
    };
  }, [token, roomId]);
}

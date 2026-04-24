import { Client } from "@stomp/stompjs";

const DEFAULT_WS_URL = "ws://localhost:8080/ws-connect";

export function createCarrotRaidStompClient(accessToken: string): Client {
  return new Client({
    brokerURL: import.meta.env.VITE_MINIGAME_WS_URL ?? DEFAULT_WS_URL,
    connectHeaders: {
      Authorization: `Bearer ${accessToken}`,
    },
    reconnectDelay: 4000,
  });
}

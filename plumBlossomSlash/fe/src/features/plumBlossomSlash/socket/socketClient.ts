import { Client } from "@stomp/stompjs";

const DEFAULT_WS_URL = "ws://localhost:8080/ws-connect";

function resolveBrokerUrl(nickname: string) {
  const base = import.meta.env.VITE_PLUM_WS_URL ?? DEFAULT_WS_URL;
  const separator = base.includes("?") ? "&" : "?";
  return `${base}${separator}nickname=${encodeURIComponent(nickname)}`;
}

export function createPlumBlossomSlashClient(nickname: string): Client {
  return new Client({
    brokerURL: resolveBrokerUrl(nickname),
    reconnectDelay: 4000,
  });
}

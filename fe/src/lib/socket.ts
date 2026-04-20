import { Client } from '@stomp/stompjs'

const WS_URL = import.meta.env.VITE_WS_URL ?? 'ws://localhost:8080/ws-connect'

export function createSocketClient(token: string): Client {
  return new Client({
    brokerURL: WS_URL,
    connectHeaders: { Authorization: `Bearer ${token}` },
    reconnectDelay: 5000,
  })
}

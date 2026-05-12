import { Client } from '@stomp/stompjs'

const WS_URL = import.meta.env.VITE_WS_URL ?? 'ws://localhost:8080/ws-connect'

/**
 * roomId를 query string으로 박아 nginx가 roomId-consistent hash로 같은 방 사용자를
 * 같은 BE 인스턴스에 라우팅하게 함. STOMP는 in-memory SimpleBroker라 서버 간 메시지
 * 공유가 안 되므로 같은 방이 한 BE에 모이는 게 필수.
 *
 * roomId가 빈 문자열이면 query 생략 (대기실 진입 전 / 잘못된 호출 방어).
 */
export function createSocketClient(token: string, roomId?: string): Client {
  const url = roomId
    ? `${WS_URL}?roomId=${encodeURIComponent(roomId)}`
    : WS_URL
  return new Client({
    brokerURL: url,
    connectHeaders: { Authorization: `Bearer ${token}` },
    reconnectDelay: 5000,
  })
}

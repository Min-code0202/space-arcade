import { useEffect, useRef } from 'react'
import { useSocketStore } from '../store/socketStore'
import type { SocketEvent } from '../types/game'

type Handler = (event: SocketEvent) => void

// /topic/room/{roomId} 구독 헬퍼. handler 변경 시 재구독 방지 위해 ref로 보관.
export function useRoomSocket(roomId: string | undefined, handler: Handler) {
  const client = useSocketStore((s) => s.client)
  const connected = useSocketStore((s) => s.connected)
  const handlerRef = useRef(handler)
  handlerRef.current = handler

  useEffect(() => {
    if (!client || !connected || !roomId) return

    const sub = client.subscribe(`/topic/room/${roomId}`, (msg) => {
      try {
        const event = JSON.parse(msg.body) as SocketEvent
        console.log(`[ROOM ${new Date().toISOString()}]`, event.eventType, event.payload)
        handlerRef.current(event)
      } catch {
        console.error('[room event parse error]', msg.body)
      }
    })

    return () => sub.unsubscribe()
  }, [client, connected, roomId])
}

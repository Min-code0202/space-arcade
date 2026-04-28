import { useEffect } from 'react'
import { useUserStore } from '../store/userStore'
import { useRoomStore } from '../store/roomStore'
import { useSocketStore } from '../store/socketStore'
import { useToastStore } from '../store/toastStore'
import { createSocketClient } from '../lib/socket'
import type {
  SocketEvent,
  EnterRoomPayload,
  GameLoadPayload,
  RoomSyncPayload,
  RoomJoinPayload,
} from '../types/game'

export function useSocketLifecycle() {
  const token = useUserStore((s) => s.token)
  const roomId = useRoomStore((s) => s.roomId)

  useEffect(() => {
    if (import.meta.env.DEV) return
    if (!token || !roomId) return

    const client = createSocketClient(token)
    useSocketStore.getState().setClient(client)

    client.onConnect = () => {
      useSocketStore.getState().setConnected(true)

      // private 채널: ENTER_ROOM, ROOM_SYNC 등
      client.subscribe('/user/queue/private', (msg) => {
        try {
          const event = JSON.parse(msg.body) as SocketEvent
          console.log(`[PRIVATE ${new Date().toISOString()}]`, event.eventType, event.payload)
          if (event.eventType === 'ENTER_ROOM') {
            const payload = event.payload as EnterRoomPayload
            useRoomStore.getState().setParticipants(payload.participants)
          }
          if (event.eventType === 'ROOM_SYNC') {
            const payload = event.payload as RoomSyncPayload
            useRoomStore
              .getState()
              .setParticipants(
                payload.participantNicknames.map((nickname) => ({ nickname })),
              )
          }
        } catch {
          console.error('[private parse error]', msg.body)
        }
      })

      // 방 브로드캐스트 채널: 페이지 전환 갭에서 GAME_LOAD 누락을 방지하기 위한 전역 구독
      client.subscribe(`/topic/room/${roomId}`, (msg) => {
        try {
          const event = JSON.parse(msg.body) as SocketEvent
          console.log(`[GLOBAL ${new Date().toISOString()}]`, event.eventType, event.payload)
          if (event.eventType === 'GAME_LOAD') {
            useRoomStore.getState().setCurrentGameLoad(event.payload as GameLoadPayload)
          }
          if (event.eventType === 'ROOM_JOIN') {
            const payload = event.payload as RoomJoinPayload
            useRoomStore.getState().addParticipant(payload.nickname)
          }
        } catch {
          console.error('[global room event parse error]', msg.body)
        }
      })

      // error 채널
      client.subscribe('/user/queue/errors', (msg) => {
        let message = msg.body || '서버 오류가 발생했습니다.'
        try {
          const body = JSON.parse(msg.body)
          message = body?.message ?? body?.error ?? message
        } catch {
          // leave body as-is
        }
        useToastStore.getState().push('error', message)
      })

      // 방 입장 직후 현재 방 상태 요청 (참가자 목록 등 hydrate)
      client.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({ eventType: 'ROOM_SYNC', payload: {} }),
      })
    }

    client.activate()

    return () => {
      client.deactivate()
      useSocketStore.getState().disconnect()
    }
  }, [token, roomId])
}

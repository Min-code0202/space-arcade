import type { SocketEvent } from '../types/game'

export type RoomEventHandler = (event: SocketEvent) => void

const listeners = new Set<RoomEventHandler>()

export function registerRoomListener(handler: RoomEventHandler) {
  listeners.add(handler)
}

export function unregisterRoomListener(handler: RoomEventHandler) {
  listeners.delete(handler)
}

export function dispatchRoomEvent(event: SocketEvent) {
  listeners.forEach((fn) => {
    try {
      fn(event)
    } catch (e) {
      console.error('[room listener error]', e)
    }
  })
}

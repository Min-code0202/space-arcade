import { create } from 'zustand'
import { Client } from '@stomp/stompjs'

interface SocketState {
  client: Client | null
  connected: boolean
  setClient: (client: Client) => void
  setConnected: (connected: boolean) => void
  disconnect: () => void
}

export const useSocketStore = create<SocketState>((set, get) => ({
  client: null,
  connected: false,
  setClient: (client) => set({ client }),
  setConnected: (connected) => set({ connected }),
  disconnect: () => {
    get().client?.deactivate()
    set({ client: null, connected: false })
  },
}))

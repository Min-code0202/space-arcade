import { create } from 'zustand'

interface Participant {
  nickname: string
}

interface RoomState {
  roomId: string | null
  title: string | null
  gameCount: number
  participants: Participant[]
  isHost: boolean
  setRoom: (roomId: string, title: string, gameCount: number) => void
  setParticipants: (participants: Participant[]) => void
  setIsHost: (isHost: boolean) => void
  clear: () => void
}

export const useRoomStore = create<RoomState>((set) => ({
  roomId: null,
  title: null,
  gameCount: 0,
  participants: [],
  isHost: false,
  setRoom: (roomId, title, gameCount) => set({ roomId, title, gameCount }),
  setParticipants: (participants) => set({ participants }),
  setIsHost: (isHost) => set({ isHost }),
  clear: () => set({ roomId: null, title: null, gameCount: 0, participants: [], isHost: false }),
}))

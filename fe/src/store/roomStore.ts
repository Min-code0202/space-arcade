import { create } from 'zustand'
import type { GameLoadPayload } from '../types/game'

interface Participant {
  nickname: string
}

interface RoomState {
  roomId: string | null
  title: string | null
  gameCount: number
  participants: Participant[]
  isHost: boolean
  currentGameLoad: GameLoadPayload | null
  setRoom: (roomId: string, title: string, gameCount: number) => void
  setParticipants: (participants: Participant[]) => void
  addParticipant: (nickname: string) => void
  setIsHost: (isHost: boolean) => void
  setCurrentGameLoad: (payload: GameLoadPayload | null) => void
  clear: () => void
}

export const useRoomStore = create<RoomState>((set) => ({
  roomId: null,
  title: null,
  gameCount: 0,
  participants: [],
  isHost: false,
  currentGameLoad: null,
  setRoom: (roomId, title, gameCount) => set({ roomId, title, gameCount }),
  setParticipants: (participants) => set({ participants }),
  addParticipant: (nickname) =>
    set((state) =>
      state.participants.some((p) => p.nickname === nickname)
        ? state
        : { participants: [...state.participants, { nickname }] },
    ),
  setIsHost: (isHost) => set({ isHost }),
  setCurrentGameLoad: (payload) => set({ currentGameLoad: payload }),
  clear: () => set({ roomId: null, title: null, gameCount: 0, participants: [], isHost: false, currentGameLoad: null }),
}))

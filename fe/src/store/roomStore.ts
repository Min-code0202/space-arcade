import { create } from "zustand";
import type { GameLoadPayload } from "../types/game";

interface Participant {
  nickname: string;
}

interface RoomState {
  roomId: string | null;
  title: string | null;
  gameCount: number;
  participants: Participant[];
  isHost: boolean;
  invitePin: string | null;
  currentGameLoad: GameLoadPayload | null;
  bufferedGameStarts: Record<string, unknown>;
  setRoom: (roomId: string, title: string, gameCount: number) => void;
  setInvitePin: (invitePin: string | null) => void;
  setParticipants: (participants: Participant[]) => void;
  addParticipant: (nickname: string) => void;
  setIsHost: (isHost: boolean) => void;
  setCurrentGameLoad: (payload: GameLoadPayload | null) => void;
  bufferGameStart: (eventType: string, payload: unknown) => void;
  consumeGameStart: (eventType: string) => unknown | null;
  clear: () => void;
}

export const useRoomStore = create<RoomState>((set, get) => ({
  roomId: null,
  title: null,
  gameCount: 0,
  participants: [],
  isHost: false,
  invitePin: null,
  currentGameLoad: null,
  bufferedGameStarts: {},
  setRoom: (roomId, title, gameCount) =>
    set({ roomId, title, gameCount, invitePin: null }),
  setInvitePin: (invitePin) => set({ invitePin }),
  setParticipants: (participants) => set({ participants }),
  addParticipant: (nickname) =>
    set((state) =>
      state.participants.some((p) => p.nickname === nickname)
        ? state
        : { participants: [...state.participants, { nickname }] },
    ),
  setIsHost: (isHost) => set({ isHost }),
  setCurrentGameLoad: (payload) => set({ currentGameLoad: payload }),
  bufferGameStart: (eventType, payload) =>
    set((state) => ({
      bufferedGameStarts: { ...state.bufferedGameStarts, [eventType]: payload },
    })),
  consumeGameStart: (eventType) => {
    const buffered = get().bufferedGameStarts[eventType] ?? null;
    if (buffered != null) {
      set((state) => {
        const next = { ...state.bufferedGameStarts };
        delete next[eventType];
        return { bufferedGameStarts: next };
      });
    }
    return buffered;
  },
  clear: () =>
    set({
      roomId: null,
      title: null,
      gameCount: 0,
      participants: [],
      isHost: false,
      invitePin: null,
      currentGameLoad: null,
      bufferedGameStarts: {},
    }),
}));

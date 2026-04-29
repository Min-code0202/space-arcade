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
  currentGameLoad: GameLoadPayload | null;
  bufferedGameStarts: Record<string, unknown>;
  setRoom: (roomId: string, title: string, gameCount: number) => void;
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
  currentGameLoad: null,
  bufferedGameStarts: {},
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
  bufferGameStart: (eventType, payload) =>
    set((state) => ({
      bufferedGameStarts: { ...state.bufferedGameStarts, [eventType]: payload },
    })),
  /** 마운트 전 도착한 *_START 페이로드 조회. 삭제하지 않음 — React Strict Mode 이중 마운트 시 재조회 가능하게 함. 다음 동일 이벤트는 bufferGameStart가 덮어씀. */
  consumeGameStart: (eventType) =>
    get().bufferedGameStarts[eventType] ?? null,
  clear: () =>
    set({
      roomId: null,
      title: null,
      gameCount: 0,
      participants: [],
      isHost: false,
      currentGameLoad: null,
      bufferedGameStarts: {},
    }),
}));

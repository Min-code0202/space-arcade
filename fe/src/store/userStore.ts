import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface UserState {
  nickname: string | null
  token: string | null
  setUser: (nickname: string, token: string) => void
  clear: () => void
}

export const useUserStore = create<UserState>()(
  persist(
    (set) => ({
      nickname: null,
      token: null,
      setUser: (nickname, token) => set({ nickname, token }),
      clear: () => set({ nickname: null, token: null }),
    }),
    { name: 'user' },
  ),
)

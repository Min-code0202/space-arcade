import { create } from 'zustand'

export type ToastLevel = 'error' | 'info' | 'success'

export interface Toast {
  id: number
  level: ToastLevel
  message: string
}

interface ToastState {
  toasts: Toast[]
  push: (level: ToastLevel, message: string) => void
  remove: (id: number) => void
}

const AUTO_DISMISS_MS = 3000
let nextId = 1

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  push: (level, message) => {
    const id = nextId++
    set((state) => ({ toasts: [...state.toasts, { id, level, message }] }))
    setTimeout(() => get().remove(id), AUTO_DISMISS_MS)
  },
  remove: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}))

import { Client } from '@stomp/stompjs'

export interface Timer {
  durationSeconds: number
  serverNow: string
  serverStartedAt: string
}

export interface Player {
  nickname: string
}

export interface RankEntry {
  nickname: string
  score: number
  rank: number
}

export interface GameModuleProps {
  config: unknown
  timer: Timer
  players: Player[]
  myNickname: string
  liveRanking: RankEntry[]
  socket: Client
  onEnd: (score: number) => void
}

export interface SocketEvent<T = unknown> {
  eventType: string
  payload: T
}

export interface EnterRoomPayload {
  roomId: string
  title: string
  gameCount: number
  participants: Player[]
}

export interface LoadMinigamePayload {
  gameId: string
  version?: string | null
  // 백엔드 GameStartResponse에서 추가로 오는 필드 (slot reveal 용)
  gameType?: string
  title?: string
  currentGameOrder?: number
  totalGameCount?: number
}

export interface StartMinigamePayload {
  timer: Timer
}

export interface RankPayload {
  rank: number
  score: number
  participants: RankEntry[]
}

export interface EndRoomPayload {
  title: string
  rank: number
  score: number
  participants: RankEntry[]
}

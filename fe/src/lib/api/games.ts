// Game catalog REST 엔드포인트 래퍼.
// 백엔드 GameAdminController (be/src/main/java/com/ssafy/be/domain/game/controller/GameAdminController.java) 기준.
import { api } from './client'

// GET /api/v1/games 응답 (GameListResponse record)
export interface GameSummary {
  gameId: number
  type: string             // GameType enum (e.g. DASH_DASH)
  title: string
  description: string
  estimatedSeconds: number
  author: string
  createdAt: string        // ISO LocalDateTime
}

export const listGames = () =>
  api<GameSummary[]>('/api/v1/games', { auth: false })

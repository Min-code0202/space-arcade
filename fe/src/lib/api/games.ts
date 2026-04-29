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

// JWT 필요 — `/api/v1/games`는 GameAdminController에 있어 SecurityConstants.READ_ONLY_ENDPOINTS
// (= /api/v1/rooms/**)에 포함되지 않음. api 클라이언트가 useUserStore.token을 자동 첨부.
export const listGames = () =>
  api<GameSummary[]>('/api/v1/games')

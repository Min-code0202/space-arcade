// Room 관련 REST 엔드포인트 래퍼.
// 백엔드 RoomController (be/src/main/java/com/ssafy/be/domain/room/controller/RoomController.java) 기준.
import { api } from './client'

export type RoomStatus = 'WAITING' | 'PLAYING' | 'FINISHED'

export type RoomVisibility = 'PUBLIC' | 'PRIVATE'

// GET /api/v1/rooms 응답 (RoomListResponse record)
export interface RoomSummary {
  roomId: string
  title: string
  gameCount: number
  estimatedSeconds: number
  status: RoomStatus
  /** 구버전 API 호환: 없으면 PUBLIC로 간주 */
  visibility?: RoomVisibility
  participantCount: number
}

// POST /api/v1/rooms 응답 (RoomCreateResponse)
export interface RoomCreateResponse {
  roomId: string
}

export const listRooms = () =>
  api<RoomSummary[]>('/api/v1/rooms')

export const createRoom = (
  title: string,
  gameCount: number,
  visibility: RoomVisibility = 'PUBLIC',
) =>
  api<RoomCreateResponse>('/api/v1/rooms', {
    method: 'POST',
    body: { title, gameCount, visibility },
  })

// 200 OK = 신규 입장 / ROOM_005 (이미 입장한 방) = 재진입으로 간주해 throw하지 않음.
// PRIVATE·비호스트는 요청 바디에 pin(입장 코드) 필요. 그 외 에러는 ApiError로 throw.
export const joinRoom = async (
  roomId: string,
  pin?: string | null,
): Promise<void> => {
  const trimmed = pin?.trim()
  const opts =
    trimmed != null && trimmed !== ''
      ? { method: 'POST' as const, body: { pin: trimmed } }
      : { method: 'POST' as const }
  try {
    await api<void>(`/api/v1/rooms/${roomId}`, opts)
  } catch (e) {
    if (e && typeof e === 'object' && 'code' in e && (e as { code?: string }).code === 'ROOM_005') return
    throw e
  }
}

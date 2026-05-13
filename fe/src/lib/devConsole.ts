// 브라우저 콘솔에서 게임/방 디버깅 편의 — window.__dev 노출.
//
// BE에서 dev 엔드포인트(/api/v1/dev/**)가 활성화돼야 동작.
// 활성화 조건: BE 환경변수 DEV_ENDPOINTS_ENABLED=true.
//
// 사용:
//   __dev.setGame('DRILL_DOWN')               // 현재 방을 DrillDown 한 판으로 교체
//   __dev.setGames(['DRILL_DOWN', 'FROG_HOP']) // 여러 게임 시퀀스
//   __dev.listGames()                          // 사용 가능한 GameType 목록 출력
//   __dev.currentRoom()                        // 현재 방 정보 출력
import { api, ApiError } from './api/client'
import { useRoomStore } from '../store/roomStore'

// BE GameType enum과 동기화. 새 게임 추가 시 여기도 추가.
const GAME_TYPES = [
  'DASH_DASH',
  'IN_THE_HEXAGON',
  'PLAGUE_APOTHECARY',
  'RA_FALL',
  'BUBBLE_BOOM',
  'MIRROR_TYPING',
  'BULLET_DODGE',
  'WORD_MEMORY',
  'SPELL_CASTING',
  'CARROT_RAID',
  'PLUM_BLOSSOM_SLASH',
  'FROG_HOP',
  'DRAWING',
  'MZ_TYPING',
  'ELEMENT_CLASH',
  'DRILL_DOWN',
] as const

type GameType = (typeof GAME_TYPES)[number]

function currentRoomId(): string | null {
  return useRoomStore.getState().roomId
}

async function setGames(gameTypes: GameType[]): Promise<void> {
  const roomId = currentRoomId()
  if (!roomId) {
    console.warn('[__dev] 현재 방이 없음. 대기실에 들어간 다음 다시 호출하세요.')
    return
  }
  try {
    await api(`/api/v1/dev/rooms/${roomId}/games`, {
      method: 'POST',
      body: { gameTypes },
    })
    console.info(`[__dev] room=${roomId} → games=${gameTypes.join(', ')}. 호스트가 게임 시작 누르면 반영.`)
  } catch (e) {
    if (e instanceof ApiError) {
      console.error(`[__dev] 실패: ${e.status} ${e.code ?? ''} ${e.message}`)
      if (e.status === 404 && e.message?.includes('dev')) {
        console.error('[__dev] BE에서 dev 엔드포인트 비활성. DEV_ENDPOINTS_ENABLED=true로 재배포 필요.')
      }
    } else {
      console.error('[__dev] 실패:', e)
    }
  }
}

const devApi = {
  setGame(gameType: GameType): Promise<void> {
    return setGames([gameType])
  },
  setGames,
  listGames(): readonly string[] {
    console.table(GAME_TYPES)
    return GAME_TYPES
  },
  currentRoom(): { roomId: string | null; title: string | null; gameCount: number | null } {
    const s = useRoomStore.getState()
    const info = { roomId: s.roomId, title: s.title, gameCount: s.gameCount }
    console.table(info)
    return info
  },
}

declare global {
  interface Window {
    __dev?: typeof devApi
  }
}

export function installDevConsole(): void {
  if (typeof window === 'undefined') return
  window.__dev = devApi
  // 부팅 한 번만 출력 — 너무 자주 찍으면 노이즈.
  console.info(
    '[__dev] 디버그 콘솔 활성. 사용: __dev.setGame("DRILL_DOWN") · __dev.listGames() · __dev.currentRoom()',
  )
}

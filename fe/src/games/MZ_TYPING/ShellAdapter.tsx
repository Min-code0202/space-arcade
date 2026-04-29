import { useParams } from 'react-router-dom'
import type { GameModuleProps } from '../../types/game'
import { useRoomStore } from '../../store/roomStore'
import { TypingBattleGame } from './TypingBattleGame'
import './mz-typing.css'

/**
 * fe 통합 셸이 GAME_REGISTRY를 통해 마운트하는 진입점.
 *
 * - GameModuleProps(socket, myNickname, onEnd)를 TypingBattleGame 인터페이스로 변환
 * - roomId: useSocketLifecycle이 구독하는 `/topic/room/${roomId}`와 동일해야 함 → store.roomId 우선, 없으면 라우트 param
 * - .mz-typing-game 클래스로 시맨틱 컬러 CSS 변수 스코프 격리
 */
export default function MzTypingShellAdapter(props: GameModuleProps) {
  const { roomId: routeRoomId } = useParams<{ roomId: string }>()
  const storeRoomId = useRoomStore((s) => s.roomId)
  const roomId = (storeRoomId || routeRoomId) ?? ''

  return (
    <div
      className="mz-typing-game mz-typing-rave-shell"
      style={{
        width: 'min(100%, calc(100vh * 16 / 9))',
        aspectRatio: '16 / 9',
        position: 'relative',
        containerType: 'size',
        overflow: 'hidden',
      }}
    >
      <div className="mz-typing-rave-bg" aria-hidden />
      <div className="mz-typing-rave-grid" aria-hidden />
      <div className="mz-typing-rave-scan" aria-hidden />
      <div className="mz-typing-rave-content h-full w-full min-h-0">
        <TypingBattleGame
          roomId={roomId ?? ''}
          nickname={props.myNickname}
          socket={props.socket}
          onEnd={props.onEnd}
        />
      </div>
    </div>
  )
}

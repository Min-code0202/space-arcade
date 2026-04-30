import { useParams } from 'react-router-dom'
import type { GameModuleProps } from '../../types/game'
import { TypingBattleGame } from './TypingBattleGame'
import './mz-typing.css'

/**
 * fe 통합 셸이 GAME_REGISTRY를 통해 마운트하는 진입점.
 *
 * - GameModuleProps(socket, myNickname, onEnd)를 TypingBattleGame 인터페이스로 변환
 * - roomId는 DASH_DASH와 동일하게 라우트 `/rooms/:roomId/game`의 param만 사용 (STOMP topic과 일치)
 * - .mz-typing-game + DJ 부스 연출 (`mz-typing.css`, Typing-Battle.zip UI 기준)
 */
export default function MzTypingShellAdapter(props: GameModuleProps) {
  const { roomId } = useParams<{ roomId: string }>()

  return (
    <div
      className="mz-typing-game mz-typing-rave-shell mz-typing-dj-shell"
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

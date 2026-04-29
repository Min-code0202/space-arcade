import { useParams } from 'react-router-dom'
import type { GameModuleProps } from '../../types/game'
import { TypingBattleGame } from './TypingBattleGame'
import './mz-typing.css'

/**
 * fe 통합 셸이 GAME_REGISTRY를 통해 마운트하는 진입점.
 *
 * - GameModuleProps(socket, myNickname, onEnd)를 TypingBattleGame 인터페이스로 변환
 * - roomId는 react-router의 useParams로 추출
 * - .mz-typing-game 클래스로 시맨틱 컬러 CSS 변수 스코프 격리
 */
export default function MzTypingShellAdapter(props: GameModuleProps) {
  const { roomId } = useParams<{ roomId: string }>()

  return (
    <div
      className="mz-typing-game"
      style={{
        /* 16:9 비율 유지: 너비 기준으로 맞추되 높이가 넘치면 높이 기준으로 축소 */
        width: 'min(100%, calc(100vh * 16 / 9))',
        aspectRatio: '16 / 9',
        position: 'relative',
        containerType: 'size',
        overflow: 'hidden',
      }}
    >
      <TypingBattleGame
        roomId={roomId ?? ''}
        nickname={props.myNickname}
        socket={props.socket}
        onEnd={props.onEnd}
      />
    </div>
  )
}

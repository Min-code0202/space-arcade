import { useParams } from 'react-router-dom'
import type { GameModuleProps } from '../../types/game'
import App from './App'
import './animations.css'

/**
 * fe 통합 셸이 GAME_REGISTRY를 통해 마운트하는 진입점.
 *
 * - 마스터 GameModuleProps(roomId 없음) → 내부 App.jsx가 기대하는 props로 변환
 * - roomId는 react-router의 useParams로 추출 (셸 라우트 `/rooms/:roomId/game`)
 * - BGM은 fe/public/music_asset/bgm/{phase}/*.mp3 (절대경로 그대로 동작)
 */
export default function InTheHexagonShellAdapter(props: GameModuleProps) {
  const { roomId } = useParams<{ roomId: string }>()
  return (
    <div style={{ width: '100%', height: '100%' }}>
      <App
        roomId={roomId ?? ''}
        myNickname={props.myNickname}
        socket={props.socket}
        onEnd={props.onEnd}
      />
    </div>
  )
}

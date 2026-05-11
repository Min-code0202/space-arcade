import { useParams } from 'react-router-dom'
import type { GameModuleProps } from '../../types/game'
import App from './App'

/**
 * 라 떨구기 (RA_FALL) — 통합 셸 진입점.
 * 컨셉: 이집트 사수가 활쏘기로 60초간 태양 표적 명중. 양궁 룰(10ring) + 콤보 보너스.
 */
export default function RaFallShellAdapter(props: GameModuleProps) {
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

import { useParams } from 'react-router-dom'
import type { GameModuleProps } from '../../types/game'
import App from './App'

/**
 * 사과게임 (APPLE_HARVEST) — 통합 셸 진입점.
 *
 * - 10×17 그리드, 1~9 사과 합 = 10이 되는 사각형 영역 선택해 제거
 * - 60초 동안 최대한 많이 제거
 * - 시드 기반 그리드 → 모든 플레이어 같은 그리드 (공정성)
 * - raw score = 제거한 사과 수 → BE persistTotalScores에서 N-rank+1 변환
 */
export default function AppleHarvestShellAdapter(props: GameModuleProps) {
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

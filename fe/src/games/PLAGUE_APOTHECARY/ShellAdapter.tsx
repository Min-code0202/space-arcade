import { useParams } from 'react-router-dom'
import type { GameModuleProps } from '../../types/game'
import App from './App'

/**
 * 역병 약제사 (PLAGUE_APOTHECARY) — 통합 셸 진입점.
 *
 * 컨셉: 1665 런던 대역병 약방 견습공 — 60초 안에 처방전(합 = 10 dram) 최대한 많이 조제.
 * - 17×10 그리드, 1~9 dram 약병 → 합 = 10인 사각형 영역 선택해 제거
 * - 시드 기반 그리드 → 모든 플레이어 같은 그리드 (공정성)
 * - raw score = 처방 완성 약병 수 → BE persistTotalScores에서 N-rank+1 변환
 */
export default function PlagueApothecaryShellAdapter(props: GameModuleProps) {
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

import { useParams } from 'react-router-dom';
import type { GameModuleProps } from '../../types/game';
import App from './App';

/**
 * fe 통합 셸이 GAME_REGISTRY를 통해 마운트하는 진입점.
 *
 * - 마스터 GameModuleProps의 socket을 그대로 재사용
 * - roomId는 react-router의 useParams로 추출 (셸 라우트 `/rooms/:roomId/game`)
 * - 컨테이너 높이 100% 보장 (GamePage가 absolute inset-0 안에 마운트)
 * - 모든 STOMP 구독·송신 로직은 App 컴포넌트가 떠안음
 *
 * 폴더 존재만으로 GamePage.tsx의 import.meta.glob에 자동 등록됨.
 */
export default function SpellCastingShellAdapter(props: GameModuleProps) {
  const { roomId } = useParams<{ roomId: string }>();
  return (
    <div style={{ width: '100%', height: '100%' }}>
      <App
        roomId={roomId ?? ''}
        myNickname={props.myNickname}
        socket={props.socket}
        onEnd={props.onEnd}
      />
    </div>
  );
}

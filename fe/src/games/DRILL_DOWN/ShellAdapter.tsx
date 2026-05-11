import { useParams } from "react-router-dom";
import type { GameModuleProps } from "../../types/game";
import App from "./App";

/**
 * fe 통합 셸이 GAME_REGISTRY를 통해 마운트하는 진입점.
 *
 * - 모든 STOMP 구독·송신은 App 컴포넌트가 떠안음 (BULLET_DODGE 패턴과 동일)
 * - roomId는 react-router의 useParams로 추출
 */
export default function DrillDownShellAdapter(props: GameModuleProps) {
  const { roomId } = useParams<{ roomId: string }>();
  return (
    <div style={{ width: "100%", height: "100%" }}>
      <App
        roomId={roomId ?? ""}
        myNickname={props.myNickname}
        socket={props.socket}
        onEnd={props.onEnd}
      />
    </div>
  );
}

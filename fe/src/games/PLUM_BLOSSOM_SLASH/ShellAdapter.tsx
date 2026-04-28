import { useParams } from "react-router-dom";
import type { GameModuleProps } from "../../types/game";
import App from "./App";

/**
 * fe 통합 셸이 GAME_REGISTRY를 통해 마운트하는 진입점.
 * GameModuleProps → 매화일섬 내부 App에 필요한 props로 변환.
 * roomId는 react-router의 useParams로 추출 (셸 라우트 `/rooms/:roomId/game`).
 */
export default function PlumBlossomSlashShellAdapter(props: GameModuleProps) {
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

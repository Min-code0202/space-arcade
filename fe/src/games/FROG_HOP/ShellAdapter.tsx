import { useParams } from "react-router-dom";
import type { GameModuleProps } from "../../types/game";
import App from "./App";

/**
 * fe 통합 셸이 GAME_REGISTRY를 통해 마운트하는 진입점.
 *
 * - GameModuleProps의 socket 그대로 재사용
 * - roomId는 router useParams로 추출 (셸 라우트 `/rooms/:roomId/game`)
 * - 컨테이너 100% — GamePage가 16:9 absolute inset-0 안에 마운트
 * - 모든 STOMP 송수신은 App에서 처리 (다른 게임과 통일)
 */
export default function FrogHopShellAdapter(props: GameModuleProps) {
  const { roomId } = useParams<{ roomId: string }>();
  return (
    <div
      style={{ width: "100%", height: "100%" }}
      onDragStart={(e) => e.preventDefault()}
    >
      <App
        roomId={roomId ?? ""}
        myNickname={props.myNickname}
        socket={props.socket}
        liveRanking={props.liveRanking}
        onEnd={props.onEnd}
      />
    </div>
  );
}

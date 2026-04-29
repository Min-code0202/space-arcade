import { useParams } from "react-router-dom";
import type { GameModuleProps } from "../../types/game";
import { MirrorTypingGame } from "./MirrorTypingGame";
import "./mirror-typing.css";

/**
 * fe 통합 셸이 GAME_REGISTRY를 통해 마운트하는 진입점.
 * - GameModuleProps → MirrorTypingGame이 필요한 props로 변환
 * - roomId는 react-router의 useParams로 추출
 * - .mirror-typing-game 클래스로 CSS 스코프 격리
 */
export default function MirrorTypingShellAdapter(props: GameModuleProps) {
  const { roomId } = useParams<{ roomId: string }>();
  return (
    <div className="mirror-typing-game" style={{ width: "100%", height: "100%" }}>
      <MirrorTypingGame
        roomId={roomId ?? ""}
        myNickname={props.myNickname}
        socket={props.socket}
        onEnd={props.onEnd}
      />
    </div>
  );
}

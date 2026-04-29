import { useParams } from "react-router-dom";
import type { GameModuleProps } from "../../types/game";
import { BubbleBoomGame } from "./BubbleBoomGame";
import "./bubble-boom.css";

/**
 * fe 통합 셸이 GAME_REGISTRY를 통해 마운트하는 진입점.
 * - GameModuleProps → BubbleBoomGame이 필요한 props로 변환
 * - roomId는 react-router의 useParams로 추출
 * - .bubble-boom-game 클래스로 CSS 스코프 격리
 */
export default function BubbleBoomShellAdapter(props: GameModuleProps) {
  const { roomId } = useParams<{ roomId: string }>();
  return (
    <div className="bubble-boom-game" style={{ width: "100%", height: "100%" }}>
      <BubbleBoomGame
        roomId={roomId ?? ""}
        myNickname={props.myNickname}
        socket={props.socket}
        onEnd={props.onEnd}
      />
    </div>
  );
}

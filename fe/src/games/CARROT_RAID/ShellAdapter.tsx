import { useParams } from "react-router-dom";
import type { GameModuleProps } from "../../types/game";
import App from "./App";
import "./styles.css";

export default function CarrotRaidShellAdapter(props: GameModuleProps) {
  const { roomId } = useParams<{ roomId: string }>();
  return (
    <div
      className="carrot-raid-root"
      // containerType: 자식이 cqw/cqh를 부모(이 div) 사이즈 기준으로 계산하게 함
      // position: 자식 absolute(예: HammerCursor)의 기준점
      // onDragStart: 모든 이미지/요소의 native drag 시작을 막음 (Firefox 등 -webkit-user-drag 미지원 환경 보완).
      onDragStart={(e) => e.preventDefault()}
      style={{
        width: "100%",
        height: "100%",
        containerType: "size",
        position: "relative",
      }}
    >
      <App
        roomId={roomId ?? ""}
        myNickname={props.myNickname}
        socket={props.socket}
        onEnd={props.onEnd}
      />
    </div>
  );
}

import { useParams } from "react-router-dom";
import type { GameModuleProps } from "../../types/game";
import App from "./App";
import "./styles.css";

export default function PlumBlossomSlashShellAdapter(props: GameModuleProps) {
  const { roomId } = useParams<{ roomId: string }>();
  return (
    <div
      className="plum-blossom-slash-root"
      // containerType: 자식이 cqw/cqh를 부모(이 div) 사이즈 기준으로 계산하게 함
      // position: 자식 absolute의 기준점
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

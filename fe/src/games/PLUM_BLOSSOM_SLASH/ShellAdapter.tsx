import { useParams } from "react-router-dom";
import type { GameModuleProps } from "../../types/game";
import App from "./App";
import "./styles.css";

export default function PlumBlossomSlashShellAdapter(props: GameModuleProps) {
  const { roomId } = useParams<{ roomId: string }>();
  return (
    <div
      className="plum-blossom-slash-root"
      style={{ width: "100%", height: "100%" }}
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

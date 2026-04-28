import { useParams } from "react-router-dom";
import type { GameModuleProps } from "../../types/game";
import App from "./App";

export default function CarrotRaidShellAdapter(props: GameModuleProps) {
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

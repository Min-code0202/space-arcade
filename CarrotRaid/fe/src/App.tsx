import { useEffect, useMemo, useState } from "react";

import type { GameResult } from "./types/game";
import { CarrotDefenseGame, createEndMinigamePayload } from "./CarrotDefenseGame";

const MINIGAME_SOCKET_URL = import.meta.env.VITE_MINIGAME_WS_URL?.trim() ?? "";

function App() {
  const [socket, setSocket] = useState<WebSocket | null>(null);

  useEffect(() => {
    if (!MINIGAME_SOCKET_URL) {
      console.info(
        "[CarrotDefenseGame] VITE_MINIGAME_WS_URL is not configured. Running without live ranking socket.",
      );
      return;
    }

    const nextSocket = new WebSocket(MINIGAME_SOCKET_URL);

    const handleOpen = () => {
      console.info("[CarrotDefenseGame] Minigame socket connected.");
    };

    const handleClose = () => {
      console.info("[CarrotDefenseGame] Minigame socket disconnected.");
    };

    const handleError = () => {
      console.warn("[CarrotDefenseGame] Minigame socket connection error.");
    };

    nextSocket.addEventListener("open", handleOpen);
    nextSocket.addEventListener("close", handleClose);
    nextSocket.addEventListener("error", handleError);
    setSocket(nextSocket);

    return () => {
      nextSocket.removeEventListener("open", handleOpen);
      nextSocket.removeEventListener("close", handleClose);
      nextSocket.removeEventListener("error", handleError);
      setSocket((currentSocket) =>
        currentSocket === nextSocket ? null : currentSocket,
      );

      if (
        nextSocket.readyState === WebSocket.OPEN ||
        nextSocket.readyState === WebSocket.CONNECTING
      ) {
        nextSocket.close();
      }
    };
  }, []);

  const nickname = useMemo(() => {
    const searchParams = new URLSearchParams(window.location.search);
    return searchParams.get("nickname")?.trim() || "Me";
  }, []);

  function handleFinish(result: GameResult) {
    const payload = createEndMinigamePayload(result);
    console.info("Minigame finished:", payload);
  }

  return (
    <CarrotDefenseGame
      socket={socket}
      nickname={nickname}
      onFinish={handleFinish}
    />
  );
}

export default App;

import { CarrotDefenseGame, createEndMinigamePayload } from "./CarrotDefenseGame";
import type { GameResult } from "./types/game";

function resolveQueryParam(key: string) {
  if (typeof window === "undefined") {
    return null;
  }
  return new URLSearchParams(window.location.search).get(key);
}

function App() {
  const nickname = resolveQueryParam("nickname")?.trim() || "Me";
  const roomId = resolveQueryParam("roomId") ?? undefined;
  const accessToken = resolveQueryParam("token") ?? undefined;

  function handleFinish(result: GameResult) {
    const payload = createEndMinigamePayload(result);
    console.info("Minigame finished:", payload);
  }

  return (
    <CarrotDefenseGame
      nickname={nickname}
      roomId={roomId}
      accessToken={accessToken}
      onFinish={handleFinish}
    />
  );
}

export default App;

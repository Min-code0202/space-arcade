import type {
  EndMinigameMessage,
  MinigameSocketIncomingMessage,
  MinigameSocketTransport,
  ScoreUpdateMinigameMessage,
} from "../types/game";

function isMinigameIncomingMessage(
  value: unknown,
): value is MinigameSocketIncomingMessage {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as { type?: unknown };
  return (
    candidate.type === "RANK_MINIGAME" ||
    candidate.type === "RANK_UPDATE_MINIGAME"
  );
}

export interface MinigameSocketAdapter extends MinigameSocketTransport {
  bindRankingListener: (
    listener: (message: MinigameSocketIncomingMessage) => void,
  ) => () => void;
}

export function createMinigameSocketAdapter(
  socket: WebSocket,
): MinigameSocketAdapter {
  return {
    send(message: EndMinigameMessage | ScoreUpdateMinigameMessage) {
      if (socket.readyState !== WebSocket.OPEN) {
        return;
      }

      socket.send(JSON.stringify(message));
    },
    bindRankingListener(listener) {
      const handleMessage = (event: MessageEvent<string>) => {
        try {
          const parsed = JSON.parse(event.data) as unknown;

          if (!isMinigameIncomingMessage(parsed)) {
            return;
          }

          listener(parsed);
        } catch {
          return;
        }
      };

      socket.addEventListener("message", handleMessage);

      return () => {
        socket.removeEventListener("message", handleMessage);
      };
    },
  };
}

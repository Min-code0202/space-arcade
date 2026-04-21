import { useEffect, useMemo } from "react";

import { createMinigameSocketAdapter } from "../socket/minigameSocketAdapter";
import type {
  MinigameSocketIncomingMessage,
  MinigameSocketTransport,
} from "../types/game";

export function useMinigameSocketBridge({
  socket,
  onRankingMessage,
}: {
  socket: WebSocket | null;
  onRankingMessage: (message: MinigameSocketIncomingMessage) => void;
}): MinigameSocketTransport | null {
  const adapter = useMemo(
    () => (socket ? createMinigameSocketAdapter(socket) : null),
    [socket],
  );

  useEffect(() => {
    if (!adapter) {
      return;
    }

    return adapter.bindRankingListener(onRankingMessage);
  }, [adapter, onRankingMessage]);

  return adapter;
}

import { useMemo } from "react";

import {
  createMinigameSocketAdapter,
  type MinigameSocketAdapter,
} from "../socket/minigameSocketAdapter";

export function useMinigameSocketBridge({
  socket,
}: {
  socket: WebSocket | null;
}): MinigameSocketAdapter | null {
  const adapter = useMemo(
    () => (socket ? createMinigameSocketAdapter(socket) : null),
    [socket],
  );

  return adapter;
}

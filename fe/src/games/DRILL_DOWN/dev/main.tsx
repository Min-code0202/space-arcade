import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import type { Client } from "@stomp/stompjs";
import App from "../App";

/**
 * DRILL_DOWN 단독 실행용 dev 진입점.
 *
 * [사용법]
 *   http://localhost:5173/src/games/DRILL_DOWN/dev/           → 5초 인트로 → 60초 굴착
 *   http://localhost:5173/src/games/DRILL_DOWN/dev/?fast=1    → 인트로 스킵
 *
 * [범위]
 *   fe Shell(로그인·방생성) 우회. STOMP 서버 없음 — mock client로 START/END 주입.
 *   App.tsx 거치므로 인트로/대기/Final result 흐름까지 검증.
 *
 * [동작]
 *   1. App 마운트 → subscribe 호출 → mock socket이 handler 등록
 *   2. 100ms 후 DRILL_DOWN_START 주입 (scheduledStartAt = now+5s, fast면 now)
 *   3. 게임 60초 종료 → App.tsx가 DRILL_DOWN_FINISH publish
 *   4. mock publish가 그걸 보고 1.5초 후 DRILL_DOWN_END 주입
 *   5. App.tsx onEnd → console.log
 */

const params = new URLSearchParams(location.search);
const isFast = params.has("fast");

const handlers: Array<(msg: { body: string }) => void> = [];

const dispatchEnv = (env: { eventType: string; payload: unknown }) => {
  const msg = { body: JSON.stringify(env) };
  handlers.forEach((h) => h(msg));
};

const mockSocket = {
  connected: true,
  publish: ({
    destination,
    body,
  }: {
    destination: string;
    body: string;
  }) => {
    console.log("[DEV publish]", destination, body);
    try {
      const env = JSON.parse(body) as {
        eventType?: string;
        payload?: {
          finalDepth?: number;
          mineralBonusDepth?: number;
          score?: number;
          currentDepth?: number;
        };
      };
      if (env.eventType === "DRILL_DOWN_FINISH") {
        const finalDepth = env.payload?.finalDepth ?? 0;
        const mineralBonusDepth = env.payload?.mineralBonusDepth ?? 0;
        const score = env.payload?.score ?? finalDepth + mineralBonusDepth;
        setTimeout(() => {
          dispatchEnv({
            eventType: "DRILL_DOWN_END",
            payload: {
              rankings: [
                {
                  userId: 1,
                  nickname: "dev",
                  finalDepth,
                  rank: 1,
                  score,
                },
              ],
              endedAt: Date.now(),
            },
          });
        }, 1500);
      }
    } catch {
      /* ignore */
    }
  },
  subscribe: (_destination: string, cb: (msg: { body: string }) => void) => {
    handlers.push(cb);
    return {
      unsubscribe: () => {
        const idx = handlers.indexOf(cb);
        if (idx >= 0) handlers.splice(idx, 1);
      },
    };
  },
} as unknown as Client;

// App이 subscribe 끝낸 직후 START 주입
const now = Date.now();
setTimeout(() => {
  dispatchEnv({
    eventType: "DRILL_DOWN_START",
    payload: {
      matchId: "dev-match",
      serverNow: now,
      scheduledStartAt: isFast ? now : now + 5000,
      seed: now,
      gameDurationSec: 60,
    },
  });
}, 100);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App
      roomId="dev-room"
      myNickname="dev"
      socket={mockSocket}
      onEnd={(score) => console.log("[DEV] App.onEnd score=", score)}
    />
  </StrictMode>,
);

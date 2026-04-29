import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Client } from '@stomp/stompjs';
import App from '../App';

/**
 * BULLET_DODGE 단독 실행용 dev 진입점.
 *
 * [사용법]
 *   fe/에서 `npm run dev` 켠 후
 *   http://localhost:5173/src/games/BULLET_DODGE/dev/                  → 5초 인트로 → 게임
 *   http://localhost:5173/src/games/BULLET_DODGE/dev/?fast=1           → 인트로 스킵하고 즉시 게임
 *
 * [범위]
 *   - fe Shell(login/방생성) 우회. STOMP 서버 없음 — 가짜 client로 START/END 주입.
 *   - App.tsx(ShellAdapter)를 거치므로 인트로/대기/safety timeout 흐름까지 검증 가능.
 *
 * [동작]
 *   1. App 마운트 → subscribe 호출 → mock socket이 handler 등록
 *   2. 100ms 후 BULLET_DODGE_START 주입 (serverStartAt = now + 5s, fast면 now)
 *   3. 게임 종료(BulletDodge가 onResult 호출) → App.tsx가 DEATH/CLEAR publish
 *   4. mock publish가 그걸 보고 1.5초 후 BULLET_DODGE_END 주입
 *   5. App.tsx onEnd 콜백 → console.log
 */

const params = new URLSearchParams(location.search);
const isFast = params.has('fast');

const handlers: Array<(msg: { body: string }) => void> = [];

const dispatchEnv = (env: { eventType: string; payload: unknown }) => {
  const msg = { body: JSON.stringify(env) };
  handlers.forEach((h) => h(msg));
};

const mockSocket = {
  connected: true,
  publish: ({ destination, body }: { destination: string; body: string }) => {
    console.log('[DEV publish]', destination, body);
    try {
      const env = JSON.parse(body) as {
        eventType?: string;
        payload?: { survivalTimeSec?: number };
      };
      if (env.eventType === 'BULLET_DODGE_DEATH' || env.eventType === 'BULLET_DODGE_CLEAR') {
        const cleared = env.eventType === 'BULLET_DODGE_CLEAR';
        setTimeout(() => {
          dispatchEnv({
            eventType: 'BULLET_DODGE_END',
            payload: {
              rankings: [
                {
                  userId: 1,
                  nickname: 'dev',
                  survivalTimeSec: cleared ? 60 : env.payload?.survivalTimeSec ?? 0,
                  rank: 1,
                  score: 1,
                  cleared,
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

// App이 subscribe 끝낸 직후에 START 주입
setTimeout(() => {
  dispatchEnv({
    eventType: 'BULLET_DODGE_START',
    payload: {
      seed: Date.now(),
      serverStartAt: isFast ? Date.now() : Date.now() + 5000,
      gameDurationSec: 60,
      phaseDurationSec: 10,
    },
  });
}, 100);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App
      roomId="dev-room"
      myNickname="dev"
      socket={mockSocket}
      onEnd={(score) => console.log('[DEV] App.onEnd score=', score)}
    />
  </StrictMode>,
);

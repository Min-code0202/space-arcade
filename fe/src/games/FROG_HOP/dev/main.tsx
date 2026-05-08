import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Client } from '@stomp/stompjs';
import App from '../App';
import type { RankEntry } from '../../../types/game';

/**
 * FROG_HOP 단독 실행용 dev 진입점.
 *
 * [사용법]
 *   - dev 모드:     `npm run dev -- --host`     →  http://<host>:5173/src/games/FROG_HOP/dev/
 *   - preview 모드: `npm run build && npm run preview -- --host`
 *                                              →  http://<host>:4173/src/games/FROG_HOP/dev/
 *   - ?fast=1 옵션: scheduledStartAt 즉시 (info 5s 안내 스킵 안 됨, 그냥 시작 시각만 당김)
 *
 * [범위]
 *   import.meta.env.DEV에 의존하지 않도록 mock socket에서 직접 START / FINAL_RANKING을 dispatch.
 *   App.tsx는 connected=true인 socket을 보고 정상 흐름으로 진입.
 */

// 이 dev 페이지가 로드됐다는 표식 — App.tsx가 production 빌드(env.DEV=false)에서도
// mock fallback을 활성화할 수 있도록.
(window as unknown as { __FROG_HOP_MOCK__?: boolean }).__FROG_HOP_MOCK__ = true;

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
        payload?: { score?: number };
      };
      // END_MINIGAME 받으면 즉시 FINAL_RANKING 응답 (delay 0 — race 방지)
      if (env.eventType === 'FROG_HOP_END_MINIGAME') {
        const myScore = env.payload?.score ?? 0;
        const others: { nickname: string; score: number }[] = [
          { nickname: '황금개구리', score: 480 },
          { nickname: '물보라', score: 420 },
          { nickname: '수련왕', score: 360 },
          { nickname: '악어조련사', score: 310 },
          { nickname: '연꽃탐험가', score: 270 },
          { nickname: '물장구#42', score: 220 },
          { nickname: '초록방랑자', score: 150 },
        ];
        const all = [...others, { nickname: 'dev개굴', score: myScore }];
        all.sort((a, b) => b.score - a.score);
        const rankings = all.map((r, i) => ({ ...r, rank: i + 1 }));
        // microtask로 한 단계 비동기 — publish 호출 스택 밖에서 setState
        queueMicrotask(() => {
          dispatchEnv({
            eventType: 'FROG_HOP_FINAL_RANKING',
            payload: { rankings },
          });
        });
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
    eventType: 'FROG_HOP_START',
    payload: {
      matchId: 'dev-frog',
      serverNow: now,
      scheduledStartAt: isFast ? now : now + 1500,
      seed: 42,
    },
  });
}, 100);

// 더미 liveRanking — 좌측 상단 보드 표시용
const mockLiveRanking: RankEntry[] = [
  { nickname: 'dev개굴', rank: 1, score: 0 },
  { nickname: '황금개구리', rank: 2, score: 380 },
  { nickname: '물보라', rank: 3, score: 320 },
  { nickname: '수련왕', rank: 4, score: 270 },
  { nickname: '악어조련사', rank: 5, score: 210 },
  { nickname: '초록방랑자', rank: 6, score: 110 },
];

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App
      roomId="dev-room"
      myNickname="dev개굴"
      socket={mockSocket}
      liveRanking={mockLiveRanking}
      onEnd={(score) => console.log('[DEV] App.onEnd score=', score)}
    />
  </StrictMode>,
);

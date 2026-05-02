import { createRoot } from 'react-dom/client';
import type { Client } from '@stomp/stompjs';
import App from '../App';

/**
 * WORD_MEMORY 단독 실행용 dev 진입점.
 *
 * [사용법]
 *   fe/에서 `npm run dev` 켠 후
 *   http://localhost:5173/src/games/WORD_MEMORY/dev/                  → 5초 인트로 → 30초 MEMORIZE → 60초 INPUT
 *   http://localhost:5173/src/games/WORD_MEMORY/dev/?fast=1           → 인트로 스킵 + MEMORIZE 2초로 단축 (INPUT/사운드/사이드바 빠른 검증)
 *
 * [범위]
 *   - fe Shell(login/방생성) 우회. STOMP 서버 없음 — 가짜 client로 START/LEADERBOARD/END 주입.
 *   - App.tsx(ShellAdapter)를 거치므로 인트로/대기/safety timeout/사이드바 흐름까지 검증 가능.
 *
 * [동작]
 *   1. App 마운트 → subscribe → mock이 handler 등록
 *   2. 100ms 후 WORD_MEMORY_START 주입 (BE PROTOCOL: matchId/serverNow/scheduledStartAt/...)
 *   3. 500ms마다 가짜 WORD_MEMORY_LEADERBOARD 주입 — 봇 4명이 랜덤하게 정답 늘려가며 본인 옆에서 경쟁
 *   4. INPUT 끝(60초) → App.tsx가 WORD_MEMORY_SUBMIT publish
 *   5. mock publish가 그걸 보고 1.5초 후 WORD_MEMORY_END 주입
 *   6. App.tsx onEnd 콜백 → console.log
 *
 * [StrictMode 미사용]
 *   useSoundManager가 풀을 매 mount에서 재생성하는데, StrictMode의 synthetic
 *   double-mount 시 첫 BGM trigger가 destroyed instance에 호출돼 무음으로 끝남.
 *
 * [자동재생 주의]
 *   브라우저 자동재생 정책상 사용자 제스처 없이 audio.play() 차단됨.
 *   페이지 진입 후 BGM이 안 들리면 화면 아무 곳이나 한 번 클릭하면 풀림.
 */

// 개발용 샘플 단어 (서버에서 내려주는 것과 동일 형태)
const MOCK_WORDS = [
  '사과', '바나나', '포도', '딸기', '수박',
  '하늘', '바람', '구름', '태양', '달',
  '강아지', '고양이', '토끼', '거북이', '햄스터',
  '학교', '도서관', '병원', '시장', '공원',
  '연필', '지우개', '가방', '책상', '의자',
  '봄', '여름', '가을', '겨울', '무지개',
];

const params = new URLSearchParams(location.search);
const isFast = params.has('fast');

const handlers: Array<(msg: { body: string }) => void> = [];

const dispatchEnv = (env: { eventType: string; payload: unknown }) => {
  const msg = { body: JSON.stringify(env) };
  handlers.forEach((h) => h(msg));
};

let myScore = 0;

const mockSocket = {
  connected: true,
  publish: ({ destination, body }: { destination: string; body: string }) => {
    console.log('[DEV publish]', destination, body);
    try {
      const env = JSON.parse(body) as {
        eventType?: string;
        payload?: { correctWords?: string[]; score?: number };
      };
      // 본인 점수 추적 — 사이드바에서 me로 표시될 때 BE처럼 동일한 score 반영.
      if (env.eventType === 'WORD_MEMORY_PROGRESS') {
        myScore = env.payload?.score ?? myScore;
      }
      if (env.eventType === 'WORD_MEMORY_SUBMIT') {
        const correctCount = env.payload?.correctWords?.length ?? 0;
        myScore = correctCount;
        setTimeout(() => {
          dispatchEnv({
            eventType: 'WORD_MEMORY_END',
            payload: {
              rankings: [
                { userId: '1', nickname: 'dev', score: correctCount, rank: 1, detail: `${correctCount}개 정답` },
                { userId: '2', nickname: '봇알파', score: Math.max(0, correctCount - 2), rank: 2, detail: '...' },
                { userId: '3', nickname: '봇베타', score: Math.max(0, correctCount - 5), rank: 3, detail: '...' },
                { userId: '4', nickname: '봇감마', score: Math.max(0, correctCount - 8), rank: 4, detail: '...' },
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

// 새 BE 스키마(matchId/serverNow/scheduledStartAt) 기반 START 주입.
const now = Date.now();
const scheduledStartAt = isFast ? now - 28_000 : now + 5_000;

setTimeout(() => {
  dispatchEnv({
    eventType: 'WORD_MEMORY_START',
    payload: {
      matchId: `dev-${now}`,
      serverNow: now,
      scheduledStartAt,
      memorizeDurationSec: 30,
      inputDurationSec: 60,
      words: MOCK_WORDS,
    },
  });
}, 100);

// 사이드바 검증용 가짜 LEADERBOARD 틱 — BE LeaderboardBroadcaster를 흉내내 500ms마다 push.
// 봇 4명이 시간이 지날수록 점수를 늘려가며 본인과 경쟁하는 모습 연출.
const BOTS = [
  { userId: '2', nickname: '봇알파', growthPerSec: 0.45 },
  { userId: '3', nickname: '봇베타', growthPerSec: 0.30 },
  { userId: '4', nickname: '봇감마', growthPerSec: 0.20 },
  { userId: '5', nickname: '봇델타', growthPerSec: 0.55 },
];
const inputStartAt = scheduledStartAt + 30_000; // MEMORIZE 끝 = INPUT 시작
setInterval(() => {
  // INPUT 페이즈 시작 전엔 모두 0
  const elapsedSec = Math.max(0, (Date.now() - inputStartAt) / 1000);
  const ranked = [
    { userId: '1', nickname: 'dev', score: myScore, isMe: true },
    ...BOTS.map((b) => ({
      userId: b.userId,
      nickname: b.nickname,
      score: Math.floor(elapsedSec * b.growthPerSec),
      isMe: false,
    })),
  ]
    .sort((a, b) => b.score - a.score)
    .map((entry, i) => ({ ...entry, rank: i + 1 }));

  const myRank = ranked.findIndex((e) => e.isMe) + 1;

  dispatchEnv({
    eventType: 'WORD_MEMORY_LEADERBOARD',
    payload: {
      leader: ranked[0],
      neighbors: ranked, // 5명 전체 — BE는 "neighborhood"이지만 dev에선 풀 리스트 OK
      myRank,
      totalPlayers: ranked.length,
      serverTime: Date.now(),
    },
  });
}, 500);

createRoot(document.getElementById('root')!).render(
  <App
    roomId="dev-room"
    myNickname="dev"
    socket={mockSocket}
    onEnd={(score) => console.log('[DEV] App.onEnd score=', score)}
  />,
);

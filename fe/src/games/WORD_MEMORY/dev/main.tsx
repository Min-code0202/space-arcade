import { createRoot } from 'react-dom/client';
import type { Client } from '@stomp/stompjs';
import App from '../App';

/**
 * WORD_MEMORY 단독 실행용 dev 진입점.
 *
 * [사용법]
 *   fe/에서 `npm run dev` 켠 후
 *   http://localhost:5173/src/games/WORD_MEMORY/dev/                  → 5초 인트로 → 30초 MEMORIZE → 60초 INPUT
 *   http://localhost:5173/src/games/WORD_MEMORY/dev/?fast=1           → 인트로 스킵 + MEMORIZE 2초로 단축 (INPUT/사운드 빠르게 검증)
 *
 * [범위]
 *   - fe Shell(login/방생성) 우회. STOMP 서버 없음 — 가짜 client로 START/END 주입.
 *   - App.tsx(ShellAdapter)를 거치므로 인트로/대기/safety timeout 흐름까지 검증 가능.
 *
 * [동작]
 *   1. App 마운트 → subscribe → mock이 handler 등록
 *   2. 100ms 후 WORD_MEMORY_START 주입
 *      normal: serverStartAt = now + 5000  → 5초 인트로
 *      fast:   serverStartAt = now − 28000 → 인트로 즉시 스킵 + MEMORIZE 2초만 남음
 *   3. INPUT 끝(60초) → App.tsx가 WORD_MEMORY_SUBMIT publish
 *   4. mock publish가 그걸 보고 1.5초 후 WORD_MEMORY_END 주입
 *   5. App.tsx onEnd 콜백 → console.log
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

const mockSocket = {
  connected: true,
  publish: ({ destination, body }: { destination: string; body: string }) => {
    console.log('[DEV publish]', destination, body);
    try {
      const env = JSON.parse(body) as { eventType?: string; payload?: { correctWords?: string[] } };
      if (env.eventType === 'WORD_MEMORY_SUBMIT') {
        const correctCount = env.payload?.correctWords?.length ?? 0;
        setTimeout(() => {
          dispatchEnv({
            eventType: 'WORD_MEMORY_END',
            payload: {
              rankings: [
                {
                  userId: '1',
                  nickname: 'dev',
                  score: correctCount,
                  rank: 1,
                  detail: `${correctCount}개 정답`,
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

setTimeout(() => {
  dispatchEnv({
    eventType: 'WORD_MEMORY_START',
    payload: {
      serverStartAt: isFast ? Date.now() - 28_000 : Date.now() + 5000,
      memorizeDurationSec: 30,
      inputDurationSec: 60,
      words: MOCK_WORDS,
    },
  });
}, 100);

createRoot(document.getElementById('root')!).render(
  <App
    roomId="dev-room"
    myNickname="dev"
    socket={mockSocket}
    onEnd={(score) => console.log('[DEV] App.onEnd score=', score)}
  />,
);

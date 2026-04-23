/**
 * 독립 개발 엔트리
 *
 * `npm run dev` 시 이 파일이 실행됨.
 * Shell의 콜백을 console.log로 mock해서 게임 모듈만 단독 테스트 가능.
 *
 * [왜 이게 필요한가]
 *   - Shell + WebSocket 서버 + Redis 없이도 애니메이션/로직 개발 가능
 *   - 30초/60초 기다리기 싫으면 아래 MEMORIZE_OVERRIDE로 단축 가능
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { WordMemoryGame } from '../WordMemoryGame';
import '../WordMemoryGame.css';

// 개발용 샘플 단어 (실제로는 서버에서 내려줌)
const MOCK_WORDS = [
  '사과', '바나나', '포도', '딸기', '수박',
  '하늘', '바람', '구름', '태양', '달',
  '강아지', '고양이', '토끼', '거북이', '햄스터',
  '학교', '도서관', '병원', '시장', '공원',
  '연필', '지우개', '가방', '책상', '의자',
  '봄', '여름', '가을', '겨울', '무지개',
];

// 개발 시 시간 단축 원하면 URL 쿼리로: ?fast=1
const isFast = new URLSearchParams(location.search).has('fast');
const serverStartAt = Date.now() - (isFast ? 28_000 : 0); // fast면 암기 단계 2초만

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WordMemoryGame
      config={{
        serverStartAt,
        payload: { words: MOCK_WORDS },
      }}
      onReady={() => console.log('[DEV] onReady')}
      onProgress={(p) => console.log('[DEV] onProgress', p)}
      onComplete={(r) => console.log('[DEV] onComplete', r)}
    />
  </StrictMode>,
);
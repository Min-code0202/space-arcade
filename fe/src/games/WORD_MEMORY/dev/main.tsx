import { createRoot } from 'react-dom/client';
import { WordMemoryGame } from '../WordMemoryGame';

/**
 * WORD_MEMORY 단독 실행용 dev 진입점.
 *
 * [사용법]
 *   fe/에서 `npm run dev` 켠 후
 *   http://localhost:5173/src/games/WORD_MEMORY/dev/                  → 정상 30초 MEMORIZE
 *   http://localhost:5173/src/games/WORD_MEMORY/dev/?fast=1           → MEMORIZE 2초로 단축 (INPUT/사운드 빠르게 검증)
 *
 * [범위]
 *   - fe Shell 우회: 로그인/방 생성 안 거치고 게임만 마운트
 *   - STOMP 연결 없음 — 싱글플레이/오프라인 검증용
 *   - onReady / onProgress / onComplete는 console.log
 *
 * [StrictMode 미사용]
 *   useSoundManager가 풀을 매 mount에서 재생성하는데, StrictMode의 synthetic
 *   double-mount 시 첫 BGM trigger가 destroyed instance에 호출돼 무음으로 끝남.
 *   dev 단독 검증에선 StrictMode 이점보다 이 회피가 우선.
 *
 * [자동재생 주의]
 *   브라우저 자동재생 정책상 사용자 제스처 없이 audio.play() 차단됨.
 *   페이지 진입 후 BGM이 안 들리면 화면 아무 곳이나 한 번 클릭하면 풀림
 *   (이후 모든 사운드 정상). 새로고침 후엔 다시 클릭 한 번 필요할 수 있음.
 *
 * [재시작]
 *   브라우저 새로고침 (F5) → serverStartAt 다시 캡처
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
const serverStartAt = Date.now() - (isFast ? 28_000 : 0);

createRoot(document.getElementById('root')!).render(
  <WordMemoryGame
    config={{
      serverStartAt,
      payload: { words: MOCK_WORDS },
    }}
    onReady={() => console.log('[DEV] onReady')}
    onProgress={(p) => console.log('[DEV] onProgress', p)}
    onComplete={(r) => console.log('[DEV] onComplete', r)}
  />,
);

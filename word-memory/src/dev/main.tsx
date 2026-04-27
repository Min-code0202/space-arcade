/**
 * 독립 개발 엔트리
 *
 * 두 가지 모드:
 *   1. URL 쿼리로 ?roomId=xxx&token=yyy (&broker=ws://...) 주면 Shell 어댑터 모드
 *      → 실제 STOMP 연결 + WORD_MEMORY_JOIN 송신 → 서버가 셔플 단어 회신
 *   2. 쿼리 없으면 standalone 모드
 *      → MOCK_WORDS 30개로 즉시 시작 (오프라인 코어 검증용)
 *
 * fe/ 통합 후에는 이 파일은 제거되고, 공통 Shell이 WordMemoryGame 또는
 * 어댑터를 직접 마운트하는 구조가 된다.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { WordMemoryGame } from '../WordMemoryGame';
import { WordMemoryShellAdapter } from './WordMemoryShellAdapter';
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

const params = new URLSearchParams(location.search);
const roomId = params.get('roomId');
const token = params.get('token');
const broker = params.get('broker') ?? 'ws://localhost:8080/ws-connect';

// 개발 시 시간 단축 원하면 URL 쿼리로: ?fast=1 (standalone 모드 전용)
const isFast = params.has('fast');
const serverStartAt = Date.now() - (isFast ? 28_000 : 0);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {roomId && token ? (
      <WordMemoryShellAdapter brokerURL={broker} accessToken={token} roomId={roomId} />
    ) : (
      <WordMemoryGame
        config={{
          serverStartAt,
          payload: { words: MOCK_WORDS },
        }}
        onReady={() => console.log('[DEV] onReady')}
        onProgress={(p) => console.log('[DEV] onProgress', p)}
        onComplete={(r) => console.log('[DEV] onComplete', r)}
      />
    )}
  </StrictMode>,
);

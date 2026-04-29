import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SpellCasting } from '../SpellCasting';
import type { SpellCastingLeaderboardPayload } from '../socket/types';

/**
 * SPELL_CASTING 단독 실행용 dev 진입점.
 *
 * [사용법]
 *   fe/에서 `pnpm run dev` 켠 후
 *   http://localhost:5173/src/games/SPELL_CASTING/dev/ 접속
 *
 * [범위]
 *   - fe Shell 우회: 로그인/방 생성 안 거치고 게임만 마운트
 *   - STOMP 연결 없음 — 싱글플레이/오프라인 검증용
 *   - 결과/이벤트는 console.log
 *   - leaderboard는 mock 데이터로 RankingBoard UI만 검증 (실제 데이터는 통합 셸에서)
 */

const mockLeaderboard: SpellCastingLeaderboardPayload = {
  leader: { userId: '101', nickname: '메테오장인', score: 5400, rank: 1, isMe: false },
  neighbors: [
    { userId: '102', nickname: '얼음현자', score: 4200, rank: 2, isMe: false },
    { userId: '0', nickname: 'Me', score: 3800, rank: 3, isMe: true },
    { userId: '103', nickname: '바람술사', score: 3100, rank: 4, isMe: false },
    { userId: '104', nickname: '돌의방패', score: 2400, rank: 5, isMe: false },
  ],
  myRank: 3,
  totalPlayers: 6,
  serverTime: Date.now(),
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <div style={{ width: '100vw', height: '100vh' }}>
      <SpellCasting
        seed={Date.now()}
        onResult={(r) => console.log('[DEV] result', r)}
        onEvent={(e) => console.log('[DEV] event', e)}
        leaderboard={mockLeaderboard}
      />
    </div>
  </StrictMode>,
);

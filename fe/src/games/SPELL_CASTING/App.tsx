import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import type { Client } from '@stomp/stompjs';
import { SpellCasting } from './SpellCasting';
import type {
  SpellCastingEndPayload,
  SpellCastingLeaderboardPayload,
  SpellCastingStartPayload,
} from './socket/types';

/**
 * SPELL_CASTING 통합 셸 어댑터.
 *
 * [책임]
 *   - STOMP 구독: /topic/room/{roomId}, /user/queue/private
 *   - SPELL_CASTING_JOIN 송신 (BE.start()이 GAME_LOAD 후 3초 뒤 실행되므로 3.5초 대기 후 송신)
 *   - SPELL_CASTING_START 수신 → seed 추출 → SpellCasting 마운트
 *   - SpellCasting.onProgress → SPELL_CASTING_PROGRESS 송신
 *   - SPELL_CASTING_LEADERBOARD 수신 → (현재는 최신 데이터만 보관, UI는 후속)
 *   - SPELL_CASTING_END 수신 → 결과 화면 + 셸에 onEnd 알림
 *
 * [BE 프로토콜]
 *   서버→클라: SPELL_CASTING_START / SPELL_CASTING_LEADERBOARD / SPELL_CASTING_END
 *   클라→서버: SPELL_CASTING_JOIN / SPELL_CASTING_PROGRESS
 *
 * [WORD_MEMORY와 다른 점]
 *   - SUBMIT 없음 — PROGRESS 마지막 값이 곧 최종 점수
 *   - 모든 플레이어 동일 seed (개인 셔플 X)
 */

const PRIVATE_QUEUE = '/user/queue/private';
const ROOM_TOPIC = (roomId: string) => `/topic/room/${roomId}`;

/**
 * BE GameService.DELAY_SECONDS = 3 (loadNextGame 후 3초 뒤 GameHandler.start() 호출).
 * start() 전에 JOIN 보내면 BE의 sessions가 비어 무시됨 → 3.5초 후 송신.
 */
const JOIN_DELAY_MS = 3500;

interface AppProps {
  roomId: string;
  myNickname: string;
  socket: Client;
  onEnd: (score: number) => void;
}

export default function App({ roomId, myNickname, socket, onEnd }: AppProps): ReactElement {
  const [startPayload, setStartPayload] = useState<SpellCastingStartPayload | null>(null);
  const [endResult, setEndResult] = useState<SpellCastingEndPayload | null>(null);
  const [leaderboard, setLeaderboard] = useState<SpellCastingLeaderboardPayload | null>(null);

  // 가장 최근 score 보관 — END 신호가 와도 onEnd에 점수 넘겨주기 위함
  const lastScoreRef = useRef(0);

  useEffect(() => {
    if (!socket || !roomId) return;

    const dispatch = (message: { body: string }) => {
      try {
        const env = JSON.parse(message.body) as { eventType?: string; payload?: unknown };
        switch (env.eventType) {
          case 'SPELL_CASTING_START':
            setStartPayload(env.payload as SpellCastingStartPayload);
            setEndResult(null);
            return;
          case 'SPELL_CASTING_LEADERBOARD':
            setLeaderboard(env.payload as SpellCastingLeaderboardPayload);
            return;
          case 'SPELL_CASTING_END':
            setEndResult(env.payload as SpellCastingEndPayload);
            return;
          default:
            return;
        }
      } catch {
        // ignore malformed frames
      }
    };

    const subRoom = socket.subscribe(ROOM_TOPIC(roomId), dispatch);
    const subPrivate = socket.subscribe(PRIVATE_QUEUE, dispatch);

    const joinTimer = setTimeout(() => {
      socket.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({ eventType: 'SPELL_CASTING_JOIN', payload: null }),
      });
    }, JOIN_DELAY_MS);

    return () => {
      clearTimeout(joinTimer);
      try { subRoom.unsubscribe(); } catch { /* ignore */ }
      try { subPrivate.unsubscribe(); } catch { /* ignore */ }
    };
  }, [socket, roomId]);

  const handleProgress = useCallback(
    (progress: { score: number }) => {
      lastScoreRef.current = progress.score;
      socket?.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({
          eventType: 'SPELL_CASTING_PROGRESS',
          payload: { score: progress.score },
        }),
      });
    },
    [socket, roomId],
  );

  // 라운드 종료 신호 수신 → 결과 보여주고 셸에 onEnd 알림
  useEffect(() => {
    if (!endResult) return;
    const myRow = endResult.rankings.find((r) => r.nickname === myNickname);
    onEnd(myRow?.score ?? lastScoreRef.current);
  }, [endResult, myNickname, onEnd]);

  if (endResult) {
    return <RoundResultBoard result={endResult} />;
  }
  if (!startPayload) {
    return <WaitingView />;
  }

  // BE seed는 long(64bit) — JS number는 53bit 안전. 고비트가 필요한 결정론은
  // 영향 없을 정도 (Mulberry32가 32bit 시드만 사용). 변환 보장 위해 number 캐스팅.
  return (
    <SpellCasting
      key={startPayload.serverStartAt}
      seed={Number(startPayload.seed)}
      onProgress={handleProgress}
      leaderboard={leaderboard}
    />
  );
}

// ============================================================
//  서브 뷰
// ============================================================

function WaitingView(): ReactElement {
  return (
    <div style={overlayStyle}>
      <div style={{ fontSize: 18, opacity: 0.85 }}>마법 영창 대기 중…</div>
    </div>
  );
}

function RoundResultBoard({ result }: { result: SpellCastingEndPayload }): ReactElement {
  return (
    <div style={overlayStyle}>
      <div style={{ fontSize: 26, marginBottom: 20, fontWeight: 700, letterSpacing: '0.04em' }}>
        영창 종료
      </div>
      <ol style={{ margin: 0, padding: 0, listStyle: 'none', textAlign: 'left' }}>
        {result.rankings.map((r) => (
          <li key={r.userId} style={{ padding: '6px 0', fontSize: 16 }}>
            {r.rank}위 — <strong>{r.nickname}</strong>: {r.score.toLocaleString()}점{' '}
            <span style={{ opacity: 0.7, fontSize: 13 }}>({r.detail})</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const overlayStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#ffffff',
  fontFamily: 'Pretendard, sans-serif',
  background: '#0a0820',
};

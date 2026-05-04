import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import type { Client } from '@stomp/stompjs';
import { SpellCasting } from './SpellCasting';
import WaitingForOthers from '../../components/WaitingForOthers';
import {
  useMinigameSync,
  useScheduledFlowStart,
  type MinigameStartCommon,
} from '../../lib/minigameSync';
import type { RankEntry } from '../../types/game';
import type {
  SpellCastingEndPayload,
  SpellCastingLeaderboardPayload,
} from './socket/types';

/**
 * SPELL_CASTING 통합 셸 어댑터.
 *
 * [책임]
 *   - STOMP 구독: /topic/room/{roomId}, /user/queue/private
 *   - SPELL_CASTING_START 수신 → seed 추출 → SpellCasting 마운트 + SPELL_CASTING_JOIN 송신
 *     (JOIN은 세션이 생성된 START 이후에 보내야 BE onJoin이 실제로 처리됨)
 *   - SpellCasting.onProgress → SPELL_CASTING_PROGRESS 송신
 *   - SPELL_CASTING_LEADERBOARD 수신 → 라이브 랭킹 보드 데이터로 사용
 *   - SPELL_CASTING_END 수신 → finalRanking 포함해 셸에 onEnd 알림
 *
 * [BE 프로토콜]
 *   서버→클라: SPELL_CASTING_START / SPELL_CASTING_LEADERBOARD / SPELL_CASTING_END
 *   클라→서버: SPELL_CASTING_JOIN / SPELL_CASTING_PROGRESS
 *
 * [WORD_MEMORY와 다른 점]
 *   - SUBMIT 없음 — PROGRESS 마지막 값이 곧 최종 점수
 *   - 모든 플레이어 동일 seed (개인 셔플 X)
 */

interface AppProps {
  roomId: string;
  myNickname: string;
  socket: Client;
  onEnd: (score: number, finalRanking?: RankEntry[]) => void;
}

interface SpellCastingMatchInfo extends MinigameStartCommon {
  durationSec: number;
  seed: number;
  comboCap: number;
  sequenceLengthBase: number;
  sequenceLengthMax: number;
  sequenceLengthStepDivisor: number;
}

// 필수 필드 누락 시 null 반환 — BE가 표준 스키마로 보냄을 전제.
function normalizeSpellStart(raw: unknown): SpellCastingMatchInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const matchId = typeof r.matchId === 'string' ? r.matchId : null;
  const serverNow = typeof r.serverNow === 'number' ? r.serverNow : null;
  const scheduledStartAt =
    typeof r.scheduledStartAt === 'number' ? r.scheduledStartAt : null;
  const seed = typeof r.seed === 'number' ? r.seed : null;
  const durationSec = typeof r.durationSec === 'number' ? r.durationSec : null;
  const comboCap = typeof r.comboCap === 'number' ? r.comboCap : null;
  const sequenceLengthBase =
    typeof r.sequenceLengthBase === 'number' ? r.sequenceLengthBase : null;
  const sequenceLengthMax =
    typeof r.sequenceLengthMax === 'number' ? r.sequenceLengthMax : null;
  const sequenceLengthStepDivisor =
    typeof r.sequenceLengthStepDivisor === 'number'
      ? r.sequenceLengthStepDivisor
      : null;
  if (
    matchId == null ||
    serverNow == null ||
    scheduledStartAt == null ||
    seed == null ||
    durationSec == null ||
    comboCap == null ||
    sequenceLengthBase == null ||
    sequenceLengthMax == null ||
    sequenceLengthStepDivisor == null
  ) {
    return null;
  }
  return {
    matchId,
    serverNow,
    scheduledStartAt,
    seed,
    durationSec,
    comboCap,
    sequenceLengthBase,
    sequenceLengthMax,
    sequenceLengthStepDivisor,
  };
}

export default function App({ roomId, myNickname, socket, onEnd }: AppProps): ReactElement {
  const [endResult, setEndResult] = useState<SpellCastingEndPayload | null>(null);
  const [leaderboard, setLeaderboard] = useState<SpellCastingLeaderboardPayload | null>(null);

  // 가장 최근 score 보관 — END 신호가 와도 onEnd에 점수 넘겨주기 위함
  const lastScoreRef = useRef(0);
  // 매치당 1회만 onEnd 호출하도록 가드 (중복 phase 전환 방지)
  const onEndSentRef = useRef(false);
  // 매치당 1회만 JOIN publish하도록 가드
  const joinSentRef = useRef<string | null>(null);

  // 공용 START 라이프사이클: buffer consume + ROOM/PRIVATE 구독.
  // BE가 scheduledStartAt 절대시각에 broadcast. JOIN은 별도 useEffect로 송신.
  const matchInfo = useMinigameSync<SpellCastingMatchInfo>({
    startEvent: 'SPELL_CASTING_START',
    socket,
    roomId,
    normalize: normalizeSpellStart,
    extraEvents: {
      SPELL_CASTING_LEADERBOARD: (p) =>
        setLeaderboard(p as SpellCastingLeaderboardPayload),
      SPELL_CASTING_END: (p) => setEndResult(p as SpellCastingEndPayload),
    },
  });

  // 새 매치 도착 시 endResult 리셋
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!matchInfo) return;
    setEndResult(null);
    onEndSentRef.current = false;
  }, [matchInfo?.matchId]);

  // 매치 도착 후 JOIN publish — BE LeaderboardBroadcaster가 addParticipant된 사용자에게만
  // PRIVATE push 하고, ScoreService.registerPlayer로 ZSET 등록도 JOIN 시점에 일어남.
  // BE 세션이 생성된 뒤(=START 수신 후) 보내야 onJoin이 실제로 처리됨.
  useEffect(() => {
    if (!matchInfo || !socket || !roomId) return;
    if (joinSentRef.current === matchInfo.matchId) return;
    joinSentRef.current = matchInfo.matchId;
    socket.publish({
      destination: `/app/room/${roomId}`,
      body: JSON.stringify({ eventType: 'SPELL_CASTING_JOIN', payload: null }),
    });
  }, [matchInfo, socket, roomId]);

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

  // 라운드 종료 신호 수신 → finalRanking과 함께 셸에 onEnd 알림.
  // finalRanking이 있어야 GamePage가 minigame-result phase로 전환되어 점수·순위가 노출됨.
  useEffect(() => {
    if (!endResult || onEndSentRef.current) return;
    onEndSentRef.current = true;
    const myRow = endResult.rankings.find((r) => r.nickname === myNickname);
    const finalRanking: RankEntry[] = endResult.rankings.map((r) => ({
      nickname: r.nickname,
      score: r.score,
      rank: r.rank,
    }));
    onEnd(myRow?.score ?? lastScoreRef.current, finalRanking);
  }, [endResult, myNickname, onEnd]);

  // scheduledStartAt까지 대기 — 도달 후 SpellCasting 컴포넌트 mount.
  const flowStarted = useScheduledFlowStart(matchInfo);

  if (endResult) {
    return <RoundResultBoard result={endResult} />;
  }
  if (!matchInfo) {
    return <WaitingView />;
  }
  if (!flowStarted) {
    return (
      <div className="relative w-full h-full">
        <WaitingForOthers />
      </div>
    );
  }

  // BE seed는 long(64bit) — JS number는 53bit 안전. 고비트가 필요한 결정론은
  // 영향 없을 정도 (Mulberry32가 32bit 시드만 사용). 변환 보장 위해 number 캐스팅.
  return (
    <SpellCasting
      key={matchInfo.scheduledStartAt}
      seed={Number(matchInfo.seed)}
      onProgress={handleProgress}
      leaderboard={leaderboard}
      scheduledStartAtMs={matchInfo.scheduledStartAt}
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

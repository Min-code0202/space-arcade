import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import type { Client } from '@stomp/stompjs';
import { SpellCasting } from './SpellCasting';
import WaitingForOthers from '../../components/WaitingForOthers';
import {
  useMinigameSync,
  useScheduledFlowStart,
  type MinigameStartCommon,
} from '../../lib/minigameSync';
import type {
  SpellCastingEndPayload,
  SpellCastingLeaderboardPayload,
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

/**
 * BE GameService.DELAY_SECONDS = 3 (loadNextGame 후 3초 뒤 GameHandler.start() 호출).
 * start() 전에 JOIN 보내면 BE의 sessions가 비어 무시됨 → 3.5초 후 송신.
 * (slot+portal로 mount가 GAME_LOAD+5.5s가 되면서 redundant해진 측면 있지만, 기존 안전장치 유지)
 */
const JOIN_DELAY_MS = 3500;

interface AppProps {
  roomId: string;
  myNickname: string;
  socket: Client;
  onEnd: (score: number) => void;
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

  // 공용 START/READY 라이프사이클: buffer consume + ROOM/PRIVATE 구독.
  // SPELL은 JOIN을 3.5s 지연 publish하므로 hook의 자동 publish 비활성화.
  const matchInfo = useMinigameSync<SpellCastingMatchInfo>({
    startEvent: 'SPELL_CASTING_START',
    readyEvent: 'SPELL_CASTING_JOIN',
    socket,
    roomId,
    normalize: normalizeSpellStart,
    skipReadyPublish: true,
    extraEvents: {
      SPELL_CASTING_LEADERBOARD: (p) =>
        setLeaderboard(p as SpellCastingLeaderboardPayload),
      SPELL_CASTING_END: (p) => setEndResult(p as SpellCastingEndPayload),
    },
  });

  // 새 매치 도착 시 endResult 리셋 (기존 START 핸들러의 setEndResult(null)와 동일 효과)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!matchInfo) return;
    setEndResult(null);
  }, [matchInfo?.matchId]);

  // SPELL 전용 3.5s 지연 JOIN publish (BE 시작 시점 보장 안전장치)
  useEffect(() => {
    if (!socket || !roomId) return;
    const joinTimer = setTimeout(() => {
      socket.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({ eventType: 'SPELL_CASTING_JOIN', payload: null }),
      });
    }, JOIN_DELAY_MS);
    return () => clearTimeout(joinTimer);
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

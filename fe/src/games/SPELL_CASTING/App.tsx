import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import type { Client } from '@stomp/stompjs';
import { SpellCasting } from './SpellCasting';
import WaitingForOthers from '../../components/WaitingForOthers';
import {
  useMinigameSync,
  useScheduledFlowStart,
  useServerClock,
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
 *   - SPELL_CASTING_START 수신 → seed 추출 → SpellCasting 마운트 + SPELL_CASTING_JOIN 송신
 *     (JOIN은 세션이 생성된 START 이후에 보내야 BE onJoin이 실제로 처리됨)
 *   - SpellCasting.onProgress → SPELL_CASTING_PROGRESS 송신
 *   - SPELL_CASTING_LEADERBOARD 수신 → 라이브 랭킹 보드 데이터로 사용
 *   - SPELL_CASTING_END 수신 → RoundResultBoard 7초 노출 후 onEnd(score) 호출.
 *     BE도 GameEndedEvent를 7초 지연 발행하므로 GAME_INTERMEDIATE_RANK가 그 사이에
 *     도착해 between-games로 강제 전환되는 race를 회피. (BULLET/WORD 패턴과 동일)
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

  // RoundResultBoard 7초 hold 후 호출됨 — finalRanking은 게임 자체 보드에서 이미 노출했으니
  // GamePage에 안 넘긴다. GamePage는 loading → between-games(GAME_INTERMEDIATE_RANK) 자연 진행.
  const handleFinalBoardComplete = useCallback(() => {
    if (!endResult || onEndSentRef.current) return;
    onEndSentRef.current = true;
    const myRow = endResult.rankings.find((r) => r.nickname === myNickname);
    onEnd(myRow?.score ?? lastScoreRef.current);
  }, [endResult, myNickname, onEnd]);

  // scheduledStartAt까지 대기 — 도달 후 SpellCasting 컴포넌트 mount.
  const flowStarted = useScheduledFlowStart(matchInfo);

  // BE serverNow 기반 wall-clock 보정.
  const { getServerTime } = useServerClock(matchInfo);

  if (endResult) {
    return (
      <RoundResultBoard
        result={endResult}
        myNickname={myNickname}
        onComplete={handleFinalBoardComplete}
      />
    );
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
      getServerTime={getServerTime}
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

/**
 * 게임 자체 최종 결과 보드 — BE SPELL_CASTING_END 도착 시 7초간 노출 후 onComplete 발화.
 * onComplete가 fe Shell의 onEnd를 호출 → GamePage가 between-games(누적 랭킹) phase로 전환.
 * BULLET_DODGE/WORD_MEMORY의 FinalResultBoard와 동일 시간(7s)·패턴으로 통일.
 */
function RoundResultBoard({
  result,
  myNickname,
  onComplete,
}: {
  result: SpellCastingEndPayload;
  myNickname: string;
  onComplete: () => void;
}): ReactElement {
  const HOLD_MS = 7000;
  const [secondsLeft, setSecondsLeft] = useState(Math.ceil(HOLD_MS / 1000));
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    const completedAt = Date.now() + HOLD_MS;
    const tick = setInterval(() => {
      const remain = Math.max(0, completedAt - Date.now());
      setSecondsLeft(Math.ceil(remain / 1000));
    }, 250);
    const timer = setTimeout(() => onCompleteRef.current?.(), HOLD_MS);
    return () => {
      clearInterval(tick);
      clearTimeout(timer);
    };
  }, []);

  const myRow = result.rankings.find((r) => r.nickname === myNickname);

  return (
    <div style={resultStyles.root}>
      <div style={resultStyles.eyebrow}>영창 종료</div>
      <h1 style={resultStyles.title}>마법진 봉인</h1>
      {myRow && (
        <div style={resultStyles.myRow}>
          <span style={resultStyles.myRank}>{myRow.rank}위</span>
          <span style={resultStyles.myScore}>{myRow.score.toLocaleString()}점</span>
        </div>
      )}
      <div style={resultStyles.divider} />
      <ol style={resultStyles.list}>
        {(() => {
          // top5 + 본인 row (6위 이하일 때만 본인 추가) — 다른 게임 패턴과 통일.
          const myRank = myRow?.rank ?? 0;
          const meInTop5 = myRank > 0 && myRank <= 5;
          const top5 = result.rankings.slice(0, 5);
          const showSelfRow = !meInTop5 && myRow !== undefined;
          const renderRow = (
            r: (typeof result.rankings)[number],
            key: string,
          ) => {
            const isMe = r.nickname === myNickname;
            return (
              <li
                key={key}
                style={{
                  ...resultStyles.row,
                  ...(isMe ? resultStyles.rowMe : null),
                }}
              >
                <span style={resultStyles.rowRank}>{r.rank}</span>
                <span style={resultStyles.rowName}>{r.nickname}</span>
                <span style={resultStyles.rowScore}>{r.score.toLocaleString()}</span>
                <span style={resultStyles.rowDetail}>{r.detail}</span>
              </li>
            );
          };
          return (
            <>
              {top5.map((r) => renderRow(r, `top-${r.userId}`))}
              {showSelfRow && myRow && (
                <>
                  <li
                    style={{
                      textAlign: "center",
                      color: "rgba(200, 180, 255, 0.4)",
                      fontSize: 11,
                      letterSpacing: "0.3em",
                      padding: "2px 0",
                    }}
                  >
                    ···
                  </li>
                  {renderRow(myRow, `self-${myRow.userId}`)}
                </>
              )}
            </>
          );
        })()}
      </ol>
      <div style={resultStyles.footer}>
        <span style={resultStyles.countNum}>{secondsLeft}</span>
        <span style={resultStyles.countUnit}>누적 점수 산출 중...</span>
      </div>
    </div>
  );
}

const resultStyles: Record<string, React.CSSProperties> = {
  root: {
    width: '100%',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    padding: '40px 60px',
    background:
      'radial-gradient(ellipse at 50% 30%, rgba(70, 50, 130, 0.85), rgba(8, 6, 20, 0.96) 75%)',
    color: '#ffffff',
    fontFamily: 'Pretendard, sans-serif',
  },
  eyebrow: {
    fontSize: 12,
    letterSpacing: '0.4em',
    color: 'rgba(200, 180, 255, 0.7)',
    textTransform: 'uppercase',
  },
  title: {
    margin: 0,
    fontSize: 38,
    fontWeight: 800,
    letterSpacing: '0.02em',
    textShadow: '0 0 30px rgba(170, 140, 240, 0.5)',
  },
  myRow: {
    display: 'flex',
    alignItems: 'baseline',
    gap: 16,
    marginTop: 4,
  },
  myRank: {
    fontSize: 44,
    fontWeight: 800,
    color: '#ffd166',
    textShadow: '0 0 24px rgba(255, 209, 102, 0.45)',
  },
  myScore: {
    fontSize: 18,
    color: 'rgba(255, 233, 194, 0.85)',
    fontVariantNumeric: 'tabular-nums',
  },
  divider: {
    width: '60%',
    height: 1,
    background:
      'linear-gradient(90deg, transparent, rgba(170, 140, 240, 0.4), transparent)',
  },
  list: {
    margin: 0,
    padding: 0,
    listStyle: 'none',
    width: 'min(560px, 90%)',
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
  },
  row: {
    display: 'grid',
    gridTemplateColumns: '32px 1fr auto auto',
    alignItems: 'center',
    gap: 12,
    padding: '8px 12px',
    borderRadius: 6,
    background: 'rgba(255, 255, 255, 0.04)',
    fontSize: 14,
    fontVariantNumeric: 'tabular-nums',
  },
  rowMe: {
    background: 'rgba(255, 170, 90, 0.18)',
    color: '#ffd88a',
  },
  rowRank: {
    fontWeight: 700,
    textAlign: 'center',
  },
  rowName: {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  rowScore: {
    fontWeight: 700,
  },
  rowDetail: {
    fontSize: 12,
    opacity: 0.6,
  },
  footer: {
    marginTop: 8,
    display: 'flex',
    alignItems: 'baseline',
    gap: 10,
  },
  countNum: {
    fontSize: 22,
    fontWeight: 800,
    color: '#ffd166',
    fontVariantNumeric: 'tabular-nums',
  },
  countUnit: {
    fontSize: 13,
    letterSpacing: '0.2em',
    color: 'rgba(200, 180, 255, 0.7)',
  },
};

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

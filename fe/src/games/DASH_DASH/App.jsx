import { useState, useCallback, useEffect, useRef } from 'react';
import { useGameState }       from './hooks/useGameState.js';
import { useMinigameRanking } from './hooks/useMinigameRanking.js';
import { GameCanvas }         from './components/GameCanvas.jsx';
import { HUD }                from './components/HUD.jsx';
import { RankingBoard }       from './components/RankingBoard.jsx';
import FinalRanking           from './components/FinalRanking.jsx';
import { MuteToggle }         from './components/hud/MuteToggle.jsx';
import { useToastStore }      from '../../store/toastStore.ts';
import { useMinigameSync, useScheduledFlowStart, useServerClock } from '../../lib/minigameSync.ts';
import WaitingForOthers       from '../../components/WaitingForOthers';

const ERROR_QUEUE   = '/user/queue/errors';

// 필수 필드 누락 시 null 반환 — BE가 표준 스키마(matchId/serverNow/scheduledStartAt) 보냄을 전제.
function normalizeDashStart(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const matchId = typeof raw.matchId === 'string' ? raw.matchId : null;
  const serverNow = typeof raw.serverNow === 'number' ? raw.serverNow : null;
  const scheduledStartAt =
    typeof raw.scheduledStartAt === 'number' ? raw.scheduledStartAt : null;
  const seed = typeof raw.seed === 'number' ? raw.seed : null;
  if (
    matchId === null ||
    serverNow === null ||
    scheduledStartAt === null ||
    seed === null
  ) {
    return null;
  }
  return { matchId, serverNow, scheduledStartAt, seed };
}

// 통합 플랫폼 모드 전용 컴포넌트 — GameModuleProps 인터페이스 준수.
export default function App({
  roomId,
  myNickname,
  socket,
  onEnd,
}) {
  const nickname = myNickname?.trim() || 'Me';
  const { state, onStateChange } = useGameState();
  // BE START가 안 올 가능성 대비 로컬 fallback seed
  const [fallbackSeed] = useState(() => Math.floor(Math.random() * 1_000_000) + 1);
  const [liveRanking, setLiveRanking] = useState(null);
  // handleFinish에서 항상 최신 ranking을 참조하기 위한 ref (deps 안 늘림).
  const liveRankingRef = useRef(null);
  useEffect(() => { liveRankingRef.current = liveRanking; }, [liveRanking]);
  const [engine, setEngine]       = useState(null);
  const endSentRef = useRef(false);
  // 종료 후 FinalRanking overlay 노출 → onComplete에서 onEnd 호출.
  const [showFinalRanking, setShowFinalRanking] = useState(false);
  const finalScoreRef = useRef(0);

  // 공용 START/READY 라이프사이클: buffer consume + 구독 + READY publish.
  // RANKING_UPDATE는 같은 채널을 타고 오므로 extraEvents에서 분기.
  const matchInfoFromSync = useMinigameSync({
    startEvent: 'DASH_DASH_START',
    socket,
    roomId,
    normalize: normalizeDashStart,
    extraEvents: {
      DASH_DASH_RANKING_UPDATE: (payload) => setLiveRanking(payload),
    },
  });

  // DEV: 소켓이 없으면 BE의 DASH_DASH_START 응답이 없으므로 mock matchInfo 주입.
  // (IN_THE_HEXAGON / BULLET_DODGE와 동일 패턴 — GAME_LOAD 시뮬 등에서 단독 시작 가능.)
  const [devMatchInfo, setDevMatchInfo] = useState(null);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (socket?.connected) return;
    if (matchInfoFromSync || devMatchInfo) return;
    const now = Date.now();
    setDevMatchInfo({
      matchId: 'dev-dash',
      serverNow: now,
      scheduledStartAt: now + 2000,
      seed: Math.floor(Math.random() * 1_000_000) + 1,
    });
  }, [socket, matchInfoFromSync, devMatchInfo]);

  const matchInfo = matchInfoFromSync ?? devMatchInfo;
  const seed = matchInfo?.seed ?? fallbackSeed;

  // BE serverNow 기반 wall-clock 보정.
  const { getServerTime } = useServerClock(matchInfo);

  // 새로고침 재합류 — 점수 보존 키 (매치별).
  const persistKey = matchInfo
    ? `dash:score:${matchInfo.scheduledStartAt}`
    : null;

  // 에러 채널 — 게임별로 toast로 노출
  useEffect(() => {
    if (!socket || !roomId) return;
    const pushToast = useToastStore.getState().push;
    const onError = (message) => {
      try {
        const env = JSON.parse(message.body);
        const code = env?.payload?.code ?? env?.code ?? 'UNKNOWN';
        const msg  = env?.payload?.message ?? env?.message ?? '알 수 없는 오류';
        pushToast('error', `[${code}] ${msg}`);
        console.error(`[DASH_DASH] server error ${code}: ${msg}`);
      } catch {
        // ignore
      }
    };
    const subError = socket.subscribe(ERROR_QUEUE, onError);
    return () => subError.unsubscribe();
  }, [socket, roomId]);

  // 실시간 점수 브로드캐스트 — 1Hz throttle (PLAGUE/BLOSSOM과 동일 패턴).
  // state 변경마다 publish하면 100ms 주기 폭주 → ref에 pending만 쌓고 1초마다 한 번 send.
  // 이전 송신과 동일하면 skip (dedup).
  const pendingScoreRef = useRef(null);
  const lastSentScoreRef = useRef(null);
  useEffect(() => {
    if (state.elapsedMs <= 0 || state.victoryActive) return;
    pendingScoreRef.current = { score: state.coinScore, combo: state.combo };
  }, [state.elapsedMs, state.coinScore, state.combo, state.victoryActive]);

  // 점수 변경 시 localStorage 보존 — 새로고침 재합류 시 engine.init()에서 복원용.
  useEffect(() => {
    if (!persistKey) return;
    if (state.victoryActive) {
      try {
        localStorage.removeItem(persistKey);
      } catch {
        // silent
      }
      return;
    }
    if (state.coinScore > 0) {
      try {
        localStorage.setItem(
          persistKey,
          JSON.stringify({
            coinScore: state.coinScore,
            missCount: state.missCount,
            combo: state.combo,
          }),
        );
      } catch {
        // silent
      }
    }
  }, [persistKey, state.coinScore, state.missCount, state.combo, state.victoryActive]);

  useEffect(() => {
    if (!socket || !roomId) return;
    // 새 매치 시작 시 이전 dedup 상태 초기화 — 안 그러면 라운드 간 마지막 점수와 같은 값이 skip됨.
    pendingScoreRef.current = null;
    lastSentScoreRef.current = null;
    const interval = window.setInterval(() => {
      const pending = pendingScoreRef.current;
      if (!pending || !socket.connected) return;
      const last = lastSentScoreRef.current;
      if (last && last.score === pending.score && last.combo === pending.combo) return;
      socket.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({
          eventType: 'DASH_DASH_SCORE_UPDATE',
          payload: { ...pending, sentAt: new Date().toISOString() },
        }),
      });
      lastSentScoreRef.current = pending;
    }, 1000);
    return () => window.clearInterval(interval);
  }, [socket, roomId]);

  const handleFinish = useCallback((payload) => {
    if (endSentRef.current) return;
    endSentRef.current = true;

    // raw coinScore 그대로 전송 — BE가 sort + rank 매기고 N-rank+1로 변환해서 적재.
    const rawScore = payload?.coinScore ?? payload?.score ?? 0;
    finalScoreRef.current = rawScore;

    socket?.publish({
      destination: `/app/room/${roomId}`,
      body: JSON.stringify({
        eventType: 'DASH_DASH_END_MINIGAME',
        payload: { score: rawScore },
      }),
    });

    // DEV: socket 없으면 BE의 final RANKING_UPDATE가 안 오므로 FinalRanking이 비게 됨.
    // 본인 + npc 4명으로 mock 데이터 주입해서 시각 확인 가능하도록.
    if (import.meta.env.DEV && !socket?.connected && !liveRankingRef.current) {
      const mock = {
        rank: '1',
        score: String(rawScore),
        participants: [
          { nickname,        rank: 1, score: rawScore },
          { nickname: '질주왕',     rank: 2, score: Math.max(0, rawScore - 120) },
          { nickname: '점프마스터', rank: 3, score: Math.max(0, rawScore - 260) },
          { nickname: '플립러너',   rank: 4, score: Math.max(0, rawScore - 410) },
          { nickname: '코인헌터',   rank: 5, score: Math.max(0, rawScore - 580) },
        ],
        updatedAt: new Date().toISOString(),
      };
      setLiveRanking(mock);
      liveRankingRef.current = mock;
    }

    // FinalRanking 7초 노출 후 onComplete에서 onEnd 호출.
    // 자체 결과 UI에서 이미 랭킹을 충분히 보여줬으므로 finalRanking은 전달 안 함 →
    // GamePage minigame-result phase 스킵, INTERMEDIATE_RANK 도착 시 곧장 between-games로 진입.
    setShowFinalRanking(true);
  }, [socket, roomId, nickname]);

  const handleFinalRankingComplete = useCallback(() => {
    setShowFinalRanking(false);
    onEnd?.(finalScoreRef.current);
  }, [onEnd]);

  const { ranking } = useMinigameRanking({
    currentScore: state.coinScore,
    nickname,
    liveRanking,
  });

  // scheduledStartAt까지 대기 — 도달 후 GameCanvas mount.
  const flowStarted = useScheduledFlowStart(matchInfo);

  return (
    <div style={{
      width: '100%', height: '100%',
      background: '#0c0905', overflow: 'hidden',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      containerType: 'size',
    }}>
      <div style={{
        position: 'relative',
        aspectRatio: '16 / 9',
        width: 'min(100cqw, calc(100cqh * 16 / 9))',
        height: 'min(100cqh, calc(100cqw * 9 / 16))',
        overflow: 'hidden',
        boxShadow: '0 0 40px rgba(0,0,0,0.7)',
      }}>
        {!flowStarted ? (
          <WaitingForOthers />
        ) : (
        <>
        <GameCanvas
          seed={seed}
          roomId={roomId ?? 'room_local'}
          userId={nickname}
          onStateChange={onStateChange}
          onFinish={handleFinish}
          onEngineReady={setEngine}
          scheduledStartAtMs={matchInfo?.scheduledStartAt}
          persistKey={persistKey}
          getServerTime={getServerTime}
        />
        <HUD
          elapsedMs={state.elapsedMs}
          combo={state.combo}
          coinScore={state.coinScore}
          missCount={state.missCount}
          phase={state.phase}
          phaseChanged={state.phaseChanged}
          victoryActive={state.victoryActive}
          victoryReason={state.victoryReason}
          milestoneEvent={state.milestoneEvent}
          phaseClearEvent={state.phaseClearEvent}
          paused={state.paused}
          countdown={state.countdown}
        />
        <RankingBoard ranking={ranking} />
        <MuteToggle soundManager={engine?.sound} bgmPlayer={engine?.bgm} />
        {showFinalRanking && (
          <FinalRanking
            participants={liveRanking?.participants ?? []}
            myNickname={nickname}
            onComplete={handleFinalRankingComplete}
          />
        )}
        </>
        )}
      </div>
    </div>
  );
}

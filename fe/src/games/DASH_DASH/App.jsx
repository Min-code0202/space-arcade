import { useState, useCallback, useEffect, useRef } from 'react';
import { useGameState }       from './hooks/useGameState.js';
import { useMinigameRanking } from './hooks/useMinigameRanking.js';
import { GameCanvas }         from './components/GameCanvas.jsx';
import { HUD }                from './components/HUD.jsx';
import { RankingBoard }       from './components/RankingBoard.jsx';
import { MuteToggle }         from './components/hud/MuteToggle.jsx';
import { useToastStore }      from '../../store/toastStore.ts';
import { rankBasedScore }     from '../../lib/rankScore.ts';
import { useMinigameSync, useScheduledFlowStart } from '../../lib/minigameSync.ts';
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

  // 공용 START/READY 라이프사이클: buffer consume + 구독 + READY publish.
  // RANKING_UPDATE는 같은 채널을 타고 오므로 extraEvents에서 분기.
  const matchInfo = useMinigameSync({
    startEvent: 'DASH_DASH_START',
    readyEvent: 'DASH_DASH_READY',
    socket,
    roomId,
    normalize: normalizeDashStart,
    extraEvents: {
      DASH_DASH_RANKING_UPDATE: (payload) => setLiveRanking(payload),
    },
  });

  const seed = matchInfo?.seed ?? fallbackSeed;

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

  // 실시간 점수 브로드캐스트
  useEffect(() => {
    if (!socket || !roomId) return;
    if (state.elapsedMs <= 0 || state.victoryActive) return;
    socket.publish({
      destination: `/app/room/${roomId}`,
      body: JSON.stringify({
        eventType: 'DASH_DASH_SCORE_UPDATE',
        payload: {
          score:  state.coinScore,
          combo:  state.combo,
          sentAt: new Date().toISOString(),
        },
      }),
    });
  }, [state.elapsedMs, state.coinScore, state.combo, state.victoryActive, socket, roomId]);

  const handleFinish = useCallback((payload) => {
    if (endSentRef.current) return;
    endSentRef.current = true;

    // raw coinScore는 더 이상 전송하지 않고, 최신 ranking 기준 "공정 점수"(N - rank + 1)로 대체.
    // 게임마다 metric scale이 달라도 플랫폼 zIncrBy 합산이 왜곡되지 않도록.
    void payload;  // payload.coinScore는 더 이상 사용 안 함
    const score = rankBasedScore(liveRankingRef.current?.participants, nickname);

    socket?.publish({
      destination: `/app/room/${roomId}`,
      body: JSON.stringify({
        eventType: 'DASH_DASH_END_MINIGAME',
        payload: { score },
      }),
    });

    // GamePage가 'minigame-result' 단계에서 사용할 per-game 최종 랭킹 함께 전달.
    onEnd?.(score, liveRankingRef.current?.participants);
  }, [socket, roomId, onEnd, nickname]);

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
        </>
        )}
      </div>
    </div>
  );
}

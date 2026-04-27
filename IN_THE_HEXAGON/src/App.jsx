import { useState, useCallback, useEffect, useRef } from 'react';
import { useGameState }       from './hooks/useGameState.js';
import { useMinigameRanking } from './hooks/useMinigameRanking.js';
import { GameCanvas }         from './components/GameCanvas.jsx';
import { HUD }                from './components/HUD.jsx';
import { RankingBoard }       from './components/RankingBoard.jsx';

const PRIVATE_QUEUE = '/user/queue/private';
const ERROR_QUEUE   = '/user/queue/errors';
const ROOM_TOPIC    = (roomId) => `/topic/room/${roomId}`;

// 통합 플랫폼 모드 전용 컴포넌트 — GameModuleProps 인터페이스 준수.
export default function App({
  roomId,
  myNickname,
  socket,
  onEnd,
}) {
  const nickname = myNickname?.trim() || 'Me';
  const { state, onStateChange } = useGameState();
  const [seed, setSeed]               = useState(() => Math.floor(Math.random() * 1_000_000) + 1);
  const [liveRanking, setLiveRanking] = useState(null);
  const endSentRef = useRef(false);

  // 게임별 서버 메시지 구독 + READY 전송
  useEffect(() => {
    if (!socket || !roomId) return;

    const dispatch = (message) => {
      try {
        const env = JSON.parse(message.body);
        if (!env || typeof env.eventType !== 'string') return;
        switch (env.eventType) {
          case 'IN_THE_HEXAGON_START':
            if (env.payload?.seed && Number.isFinite(env.payload.seed)) {
              setSeed(env.payload.seed);
            }
            break;
          case 'IN_THE_HEXAGON_RANKING_UPDATE':
            setLiveRanking(env.payload);
            break;
          default:
            break;
        }
      } catch {
        // ignore malformed frames
      }
    };

    const onError = (message) => {
      try {
        const env = JSON.parse(message.body);
        const code = env?.payload?.code ?? env?.code ?? 'UNKNOWN';
        const msg  = env?.payload?.message ?? env?.message ?? '알 수 없는 오류';
        console.error(`[IN_THE_HEXAGON] server error ${code}: ${msg}`);
      } catch {
        // ignore
      }
    };

    const subPrivate = socket.subscribe(PRIVATE_QUEUE, dispatch);
    const subRoom    = socket.subscribe(ROOM_TOPIC(roomId), dispatch);
    const subError   = socket.subscribe(ERROR_QUEUE, onError);

    socket.publish({
      destination: `/app/room/${roomId}`,
      body: JSON.stringify({ eventType: 'IN_THE_HEXAGON_READY', payload: {} }),
    });

    return () => {
      subPrivate.unsubscribe();
      subRoom.unsubscribe();
      subError.unsubscribe();
    };
  }, [socket, roomId]);

  // 실시간 점수 브로드캐스트
  useEffect(() => {
    if (!socket || !roomId) return;
    if (state.elapsedMs <= 0 || state.victoryActive) return;
    socket.publish({
      destination: `/app/room/${roomId}`,
      body: JSON.stringify({
        eventType: 'IN_THE_HEXAGON_SCORE_UPDATE',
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

    const score = payload?.coinScore ?? payload?.score ?? 0;

    socket?.publish({
      destination: `/app/room/${roomId}`,
      body: JSON.stringify({
        eventType: 'IN_THE_HEXAGON_END_MINIGAME',
        payload: { score },
      }),
    });

    onEnd?.(score);
  }, [socket, roomId, onEnd]);

  const { ranking } = useMinigameRanking({
    currentScore: state.coinScore,
    nickname,
    liveRanking,
  });

  return (
    <div style={{
      width: '100vw', height: '100vh',
      background: '#05080a', overflow: 'hidden',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div style={{
        position: 'relative',
        aspectRatio: '16 / 9',
        width: 'min(100vw, calc(100vh * 16 / 9))',
        height: 'min(100vh, calc(100vw * 9 / 16))',
        overflow: 'hidden',
        boxShadow: '0 0 40px rgba(0,0,0,0.7)',
      }}>
        <GameCanvas
          seed={seed}
          roomId={roomId ?? 'room_local'}
          userId={nickname}
          onStateChange={onStateChange}
          onFinish={handleFinish}
        />
        <HUD
          elapsedMs={state.elapsedMs}
          combo={state.combo}
          coinScore={state.coinScore}
          missCount={state.missCount}
          closeCallCount={state.closeCallCount}
          phase={state.phase}
          phaseChanged={state.phaseChanged}
          phaseUpcoming={state.phaseUpcoming}
          paused={state.paused}
          milestoneEvent={state.milestoneEvent}
          finaleActive={state.finaleActive}
          victoryActive={state.victoryActive}
          dashCooldown={state.dashCooldown}
          dashMax={state.dashMax}
          boosting={state.boosting}
          phaseClearEvent={state.phaseClearEvent}
          countdown={state.countdown}
        />
        <RankingBoard ranking={ranking} />
      </div>
    </div>
  );
}

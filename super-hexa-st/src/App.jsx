import { useState, useCallback, useEffect } from 'react';
import { useGameState }        from './hooks/useGameState.js';
import { useMinigameRanking }  from './hooks/useMinigameRanking.js';
import { useSuperHexagonSocket } from './socket/useSuperHexagonSocket.js';
import { GameCanvas }           from './components/GameCanvas.jsx';
import { HUD }                  from './components/HUD.jsx';
import { ResultOverlay }        from './components/ResultOverlay.jsx';
import { MenuScreen }           from './components/MenuScreen.jsx';
import { RankingBoard }         from './components/RankingBoard.jsx';

function resolveQueryParam(key) {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get(key);
}

function initialSeedFromQuery() {
  const fixed = parseInt(resolveQueryParam('seed'), 10);
  if (Number.isFinite(fixed) && fixed > 0) return fixed;
  return Math.floor(Math.random() * 1_000_000) + 1;
}

// 통합 플랫폼 연결 시 props 로 주입되고, 로컬 dev 는 URL 쿼리로 폴백.
export default function App({
  nickname: nicknameProp,
  roomId:   roomIdProp,
  accessToken: accessTokenProp,
  onFinish: onFinishProp,
} = {}) {
  const nickname    = (nicknameProp ?? resolveQueryParam('nickname'))?.trim() || 'Me';
  const roomId      = roomIdProp      ?? resolveQueryParam('roomId')  ?? undefined;
  const accessToken = accessTokenProp ?? resolveQueryParam('token')   ?? undefined;

  const { state, onStateChange, reset } = useGameState();
  const [seed, setSeed]             = useState(initialSeedFromQuery);
  const [finishPayload, setPayload] = useState(null);
  const [started, setStarted]       = useState(false);

  const { matchInfo, liveRanking, finalRanking, sendScore, sendEnd } =
    useSuperHexagonSocket({ accessToken, roomId });

  const { ranking } = useMinigameRanking({
    currentScore: state.coinScore,
    nickname,
    liveRanking,
    finalRanking,
  });

  // 서버 시드 수신 시 덮어쓰기 (통합 플랫폼 연결 시 매치 시작 동기화).
  useEffect(() => {
    if (matchInfo?.seed && Number.isFinite(matchInfo.seed)) {
      setSeed(matchInfo.seed);
    }
  }, [matchInfo?.seed]);

  // 실시간 점수 브로드캐스트 — 게임 진행 중에만.
  useEffect(() => {
    if (!started) return;
    if (state.elapsedMs <= 0) return;
    if (state.victoryActive) return;
    sendScore({
      score:  state.coinScore,
      combo:  state.combo,
      sentAt: new Date().toISOString(),
    });
  }, [started, state.elapsedMs, state.coinScore, state.combo, state.victoryActive, sendScore]);

  const handleFinish = useCallback((payload) => {
    setPayload(payload);
    const score = payload?.coinScore ?? payload?.score ?? 0;
    sendEnd({ score });
    onFinishProp?.(payload);
  }, [sendEnd, onFinishProp]);

  const handleRestart = useCallback(() => {
    reset();
    setPayload(null);
    setSeed(Math.floor(Math.random() * 1_000_000) + 1);
  }, [reset]);

  const handleExit = useCallback(() => {
    reset();
    setPayload(null);
    setStarted(false);
  }, [reset]);

  const handleStart = useCallback((chosenSeed) => {
    if (Number.isFinite(chosenSeed) && chosenSeed > 0) setSeed(chosenSeed);
    setStarted(true);
  }, []);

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
        {started && (
          <>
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
            <ResultOverlay
              payload={finishPayload}
              onRestart={handleRestart}
              onExit={handleExit}
            />
          </>
        )}
        {!started && <MenuScreen seed={seed} onStart={handleStart} />}
      </div>
    </div>
  );
}

// 통합 플랫폼 payload 헬퍼 — END_MINIGAME envelope 로 변환.
// coinScore 가 주 점수 필드, score 폴백.
export function createEndMinigamePayload(result) {
  return {
    type: 'END_MINIGAME',
    payload: { score: result?.coinScore ?? result?.score ?? 0 },
  };
}

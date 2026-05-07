import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from '../game/GameEngine.js';
import { loadSprites } from '../game/SpriteLoader.js';
import { Tutorial } from './hud/Tutorial.jsx';
import { useVisibilitySync } from '../../../hooks/useVisibilitySync.ts';

// 로딩이 너무 빠를 때도 튜토리얼을 최소 N초는 보여줌 (DASH는 에셋 로딩이 빨라 보장 필요)
const MIN_TUTORIAL_MS = 3500;

export function GameCanvas({ seed, roomId, userId, onStateChange, onFinish, onEngineReady, scheduledStartAtMs, persistKey }) {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const gameStartedAtAbsoluteRef = useRef(null);
  const [loading, setLoading] = useState(true);

  // 백그라운드 탭 → 복귀 시 wall-clock 기준으로 engine 시간 catch-up.
  // (rAF가 백그라운드에서 정지되어 elapsedMs가 멈추는 것을 보정)
  const handleVisibilityResume = useCallback(() => {
    const engine = engineRef.current;
    const startedAt = gameStartedAtAbsoluteRef.current;
    if (!engine || startedAt == null) return;
    const expectedElapsedMs = Date.now() - startedAt;
    if (expectedElapsedMs > 0) engine.catchUpElapsed(expectedElapsedMs);
  }, []);
  useVisibilitySync(handleVisibilityResume);

  useEffect(() => {
    if (!canvasRef.current) return;
    canvasRef.current?.focus();

    const start = performance.now();
    let cancelled = false;
    setLoading(true);

    // 새로고침 재합류 — scheduledStartAt이 한참 전이면 튜토리얼 짧게(또는 거의 스킵).
    // engine.catchUpElapsed가 wall-clock에 맞춰 게임 시간을 catch-up하므로 튜토리얼만 단축.
    const isResync =
      typeof scheduledStartAtMs === 'number' &&
      Date.now() > scheduledStartAtMs + 1500;
    const tutorialMs = isResync ? 600 : MIN_TUTORIAL_MS;

    loadSprites().then(sprites => {
      if (cancelled || !canvasRef.current) return;
      const elapsed = performance.now() - start;
      const wait = Math.max(0, tutorialMs - elapsed);
      setTimeout(() => {
        if (cancelled || !canvasRef.current) return;
        // 새로고침 재합류 — localStorage에서 보존된 점수 복원해 engine.init()에 주입.
        let initialScore = null;
        if (persistKey) {
          try {
            const saved = localStorage.getItem(persistKey);
            if (saved) {
              const parsed = JSON.parse(saved);
              if (parsed && typeof parsed === 'object') {
                initialScore = {
                  coinScore: typeof parsed.coinScore === 'number' ? parsed.coinScore : 0,
                  missCount: typeof parsed.missCount === 'number' ? parsed.missCount : 0,
                  maxCombo: typeof parsed.combo === 'number' ? parsed.combo : 0,
                };
              }
            }
          } catch {
            // silent
          }
        }
        const engine = new GameEngine(canvasRef.current, {
          seed, roomId, userId, onStateChange, onFinish, sprites,
          initialScore,
        });
        engine.init();
        engine.start();
        // mount 직후 복원된 점수를 React state에도 반영 → BE 첫 SCORE_UPDATE 시 0 덮어쓰기 방지.
        if (initialScore && initialScore.coinScore > 0) {
          onStateChange?.({
            coinScore: initialScore.coinScore,
            missCount: initialScore.missCount,
          });
        }
        engineRef.current = engine;
        // 늦게 mount된 클라이언트는 wall-clock 기준으로 engine 시간 catch-up.
        // BE의 scheduledStartAt = 튜토리얼 시작 시각이라 가정 → 게임 시작 시각 = scheduledStartAt + MIN_TUTORIAL_MS.
        const gameStartedAtAbsolute = scheduledStartAtMs
          ? scheduledStartAtMs + MIN_TUTORIAL_MS
          : Date.now();
        gameStartedAtAbsoluteRef.current = gameStartedAtAbsolute;
        if (scheduledStartAtMs) {
          const lateMs = Date.now() - gameStartedAtAbsolute;
          if (lateMs > 0) engine.catchUpElapsed(lateMs);
        }

        setLoading(false);
        onEngineReady?.(engine);
      }, wait);
    });

    return () => {
      cancelled = true;
      engineRef.current?.destroy();
      engineRef.current = null;
      gameStartedAtAbsoluteRef.current = null;
      onEngineReady?.(null);
    };
  }, [seed]);

  return (
    <>
      <canvas
        ref={canvasRef}
        tabIndex={0}
        style={{
          width: '100%', height: '100%', display: 'block',
          imageRendering: 'auto', outline: 'none',
        }}
      />
      {loading && (
        <div style={{
          position: 'absolute', inset: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(8,4,2,0.85)',
          zIndex: 50,
        }}>
          <Tutorial />
        </div>
      )}
    </>
  );
}

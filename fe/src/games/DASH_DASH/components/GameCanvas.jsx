import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from '../game/GameEngine.js';
import { loadSprites } from '../game/SpriteLoader.js';
import { Tutorial } from './hud/Tutorial.jsx';
import { useVisibilitySync } from '../../../hooks/useVisibilitySync.ts';

// 로딩이 너무 빠를 때도 튜토리얼을 최소 N초는 보여줌 (DASH는 에셋 로딩이 빨라 보장 필요)
const MIN_TUTORIAL_MS = 3500;

export function GameCanvas({ seed, roomId, userId, onStateChange, onFinish, onEngineReady, scheduledStartAtMs }) {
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

    loadSprites().then(sprites => {
      if (cancelled || !canvasRef.current) return;
      const elapsed = performance.now() - start;
      const wait = Math.max(0, MIN_TUTORIAL_MS - elapsed);
      setTimeout(() => {
        if (cancelled || !canvasRef.current) return;
        const engine = new GameEngine(canvasRef.current, {
          seed, roomId, userId, onStateChange, onFinish, sprites,
        });
        engine.init();
        engine.start();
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

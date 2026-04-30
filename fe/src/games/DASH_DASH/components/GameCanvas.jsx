import { useEffect, useRef, useState } from 'react';
import { GameEngine } from '../game/GameEngine.js';
import { loadSprites } from '../game/SpriteLoader.js';
import { Tutorial } from './hud/Tutorial.jsx';

// 로딩이 너무 빠를 때도 튜토리얼을 최소 N초는 보여줌 (DASH는 에셋 로딩이 빨라 보장 필요)
const MIN_TUTORIAL_MS = 3500;

export function GameCanvas({ seed, roomId, userId, onStateChange, onFinish, onEngineReady, scheduledStartAtMs }) {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!canvasRef.current) return;
    canvasRef.current?.focus();

    const start = performance.now();
    let cancelled = false;
    setLoading(true);

    // 백그라운드 탭 동안 RAF가 정지하면 elapsedMs가 멈춤 → wall-clock 기준 catch-up.
    // visibilitychange 시점에 absolute 시각 기준으로 따라잡아 모든 클라이언트가
    // 같은 wall-clock에 게임 종료하도록 정렬.
    let detachVisibility = null;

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
        if (scheduledStartAtMs) {
          const lateMs = Date.now() - gameStartedAtAbsolute;
          if (lateMs > 0) engine.catchUpElapsed(lateMs);
        }

        // 탭 복귀 시 wall-clock 기준으로 elapsedMs 따라잡기 (백그라운드 RAF 스로틀 보정).
        const handleVisibilityChange = () => {
          if (document.visibilityState !== 'visible') return;
          const expectedElapsedMs = Date.now() - gameStartedAtAbsolute;
          if (expectedElapsedMs > 0) engine.catchUpElapsed(expectedElapsedMs);
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);
        detachVisibility = () => {
          document.removeEventListener('visibilitychange', handleVisibilityChange);
        };

        setLoading(false);
        onEngineReady?.(engine);
      }, wait);
    });

    return () => {
      cancelled = true;
      detachVisibility?.();
      engineRef.current?.destroy();
      engineRef.current = null;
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
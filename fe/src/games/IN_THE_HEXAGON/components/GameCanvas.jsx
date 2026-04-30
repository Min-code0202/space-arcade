import { useEffect, useRef, useState } from 'react';
import { GameEngine } from '../game/GameEngine.js';
import { loadSprites } from '../game/SpriteLoader.js';
import { Tutorial } from './hud/Tutorial.jsx';

// HEX 에셋 로딩이 다소 걸려도 Tutorial 최소 노출 시간 보장. 빠른 로드일 때도 동일.
const MIN_TUTORIAL_MS = 3500;

export function GameCanvas({ seed, roomId, userId, onStateChange, onFinish, onEngineReady, scheduledStartAtMs }) {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const [loading, setLoading] = useState(true);
  // 콜백/식별자 refs — prop 변경 시 엔진 재생성 없이 최신값 사용
  const propsRef = useRef({ roomId, userId, onStateChange, onFinish });
  useEffect(() => {
    propsRef.current = { roomId, userId, onStateChange, onFinish };
  });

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
          seed,
          roomId:        propsRef.current.roomId,
          userId:        propsRef.current.userId,
          onStateChange: (s) => propsRef.current.onStateChange(s),
          onFinish:      (p) => propsRef.current.onFinish(p),
          sprites,
        });
        engine.init();
        engine.start();
        engineRef.current = engine;
        // 늦게 mount된 클라이언트는 wall-clock 기준으로 engine 시간 catch-up.
        if (scheduledStartAtMs) {
          const gameStartedAtAbsolute = scheduledStartAtMs + MIN_TUTORIAL_MS;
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
          background: 'rgba(2,4,8,0.92)',
          zIndex: 200,
        }}>
          <Tutorial />
        </div>
      )}
    </>
  );
}

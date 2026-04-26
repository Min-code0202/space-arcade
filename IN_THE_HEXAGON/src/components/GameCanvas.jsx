import { useEffect, useRef, useState } from 'react';
import { GameEngine } from '../game/GameEngine.js';
import { loadSprites } from '../game/SpriteLoader.js';

export function GameCanvas({ seed, roomId, userId, onStateChange, onFinish }) {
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

    let cancelled = false;
    setLoading(true);
    loadSprites().then(sprites => {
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
      setLoading(false);
    });

    return () => {
      cancelled = true;
      engineRef.current?.destroy();
      engineRef.current = null;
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
          color: '#8ab0c8',
          fontFamily: "'Cinzel', serif",
          fontSize: 'clamp(14px, 2.4cqh, 32px)',
          letterSpacing: 6, textTransform: 'uppercase',
          zIndex: 200, pointerEvents: 'none',
        }}>
          ✦ Loading assets ✦
        </div>
      )}
    </>
  );
}

import { useEffect, useRef } from 'react';
import { GameEngine } from '../game/GameEngine.js';
import { loadSprites } from '../game/SpriteLoader.js';

export function GameCanvas({ seed, roomId, userId, onStateChange, onFinish }) {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    canvasRef.current?.focus();

    let cancelled = false;
    loadSprites().then(sprites => {
      if (cancelled || !canvasRef.current) return;
      const engine = new GameEngine(canvasRef.current, {
        seed, roomId, userId, onStateChange, onFinish, sprites,
      });
      engine.init();
      engine.start();
      engineRef.current = engine;
    });

    return () => {
      cancelled = true;
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, [seed]);

  return (
    <canvas
      ref={canvasRef}
      tabIndex={0}
      style={{
        width: '100%', height: '100%', display: 'block',
        imageRendering: 'auto', outline: 'none',       // DALL-E 에셋은 smooth upscale
      }}
    />
  );
}
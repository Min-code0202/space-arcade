import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from '../game/GameEngine.js';
import { loadSprites } from '../game/SpriteLoader.js';
import { Tutorial } from './hud/Tutorial.jsx';
import { useVisibilitySync } from '../../../hooks/useVisibilitySync.ts';
import { COUNTDOWN } from '../game/constants.js';

// HEX 에셋 로딩이 다소 걸려도 Tutorial 최소 노출 시간 보장. 빠른 로드일 때도 동일.
// 피드백: 3.5s는 너무 짧아 설명 못 읽음 → 5s로 증가 (BUBBLE_BOOM과 동일).
const MIN_TUTORIAL_MS = 5000;
// 실제 gameplay 시작 anchor 보정용 — 카운트다운(현재 6초)이 끝나야 elapsedMs가 0부터 흐름.
const COUNTDOWN_MS = COUNTDOWN.DURATION * 1000;

export function GameCanvas({ seed, roomId, userId, onStateChange, onFinish, onEngineReady, scheduledStartAtMs, persistKey, getServerTime }) {
  const nowFn = getServerTime ?? Date.now;
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const gameStartedAtAbsoluteRef = useRef(null);
  const [loading, setLoading] = useState(true);
  // 콜백/식별자 refs — prop 변경 시 엔진 재생성 없이 최신값 사용
  const propsRef = useRef({ roomId, userId, onStateChange, onFinish });
  useEffect(() => {
    propsRef.current = { roomId, userId, onStateChange, onFinish };
  });

  // 백그라운드 탭 → 복귀 시 wall-clock 기준으로 engine 시간 catch-up.
  // (rAF가 백그라운드에서 정지되어 게임 시간이 손실되는 것을 보정)
  const handleVisibilityResume = useCallback(() => {
    const engine = engineRef.current;
    const startedAt = gameStartedAtAbsoluteRef.current;
    if (!engine || startedAt == null) return;
    const expectedElapsedMs = nowFn() - startedAt;
    if (expectedElapsedMs > 0) engine.catchUpElapsed(expectedElapsedMs);
  }, []);
  useVisibilitySync(handleVisibilityResume);

  useEffect(() => {
    if (!canvasRef.current) return;
    canvasRef.current?.focus();

    const start = performance.now();
    let cancelled = false;
    setLoading(true);
    // 새로고침 재합류 — 튜토리얼 화면 완전 스킵. 이미 게임 진행 중이라 설명 다시 안 보여줌.
    const isResync =
      typeof scheduledStartAtMs === 'number' &&
      nowFn() > scheduledStartAtMs + 1500;
    const tutorialMs = isResync ? 0 : MIN_TUTORIAL_MS;
    loadSprites().then(sprites => {
      if (cancelled || !canvasRef.current) return;
      const elapsed = performance.now() - start;
      const wait = Math.max(0, tutorialMs - elapsed);
      setTimeout(() => {
        if (cancelled || !canvasRef.current) return;
        // 새로고침 재합류 — localStorage에서 이전 점수 복원해 engine.init()에 주입.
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
          seed,
          roomId:        propsRef.current.roomId,
          userId:        propsRef.current.userId,
          onStateChange: (s) => propsRef.current.onStateChange(s),
          onFinish:      (p) => propsRef.current.onFinish(p),
          sprites,
          initialScore,
        });
        engine.init();
        engine.start();
        engineRef.current = engine;
        // mount 직후 복원된 점수를 React state에도 반영 → BE 첫 SCORE_UPDATE 시 0 덮어쓰기 방지.
        if (initialScore && initialScore.coinScore > 0) {
          propsRef.current.onStateChange?.({
            coinScore: initialScore.coinScore,
            missCount: initialScore.missCount,
          });
        }
        // 실제 gameplay 시작 = scheduledStartAt + tutorial(3.5s) + countdown(6s) = +9.5s.
        // catchUpElapsed의 anchor는 elapsedMs=0 시점이라 카운트다운까지 모두 포함해야 함.
        // 이전엔 MIN_TUTORIAL_MS만 더해서 카운트다운 6초가 빠져 timer가 6초 빨라 보였음.
        if (scheduledStartAtMs) {
          const gameStartedAtAbsolute = scheduledStartAtMs + MIN_TUTORIAL_MS + COUNTDOWN_MS;
          gameStartedAtAbsoluteRef.current = gameStartedAtAbsolute;
          const lateMs = nowFn() - gameStartedAtAbsolute;
          if (lateMs > 0) engine.catchUpElapsed(lateMs);
        } else {
          gameStartedAtAbsoluteRef.current = nowFn();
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
          background: 'rgba(2,4,8,0.92)',
          zIndex: 200,
        }}>
          <Tutorial />
        </div>
      )}
    </>
  );
}

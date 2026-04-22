import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { BulletDodgeGame } from '../core/BulletDodgeGame';
import type { GameSnapshot } from '../core/BulletDodgeGame';
import type { BulletDodgeEvent, BulletDodgeResult } from '../core/types';
import { CanvasRenderer } from '../render/CanvasRenderer';
import { AssetLoader } from '../render/AssetLoader';
import { GAME_ASSETS, type GameAssetKey } from '../render/assetRegistry';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../core/constants';
import { useGameLoop } from './useGameLoop';

/**
 * BulletDodge 컴포넌트의 외부 props.
 */
export interface BulletDodgeProps {
  /** 결정론 시드. 미지정 시 싱글플레이(Date.now() 사용). */
  seed?: number;
  /** 게임 종료 시 1회 호출. */
  onResult?: (result: BulletDodgeResult) => void;
  /** 페이즈 업, 사망 순간 등 게임 중 이벤트. */
  onEvent?: (event: BulletDodgeEvent) => void;
  /** 자동 시작 여부. true면 마운트 즉시 카운트다운 시작. */
  autoStart?: boolean;
  /** 히트박스 디버그 오버레이 초기 표시 여부. 개발 중 기본 true 권장. */
  initialShowHitbox?: boolean;
}

/**
 * Bullet Dodge 미니게임 React 컴포넌트.
 *
 * [마운트 플로우]
 * 1. AssetLoader 생성 → loadAll() 대기
 * 2. 로드 완료되면 CanvasRenderer + BulletDodgeGame 생성
 * 3. autoStart면 카운트다운 시작
 *
 * [설계 원칙]
 * - 에셋 로딩 전에는 "로딩 중" UI를 보여준다.
 * - 에셋 실패 시에도 fallback 모드로 게임은 정상 동작.
 * - 게임 상태는 React state에 두지 않음 (매 프레임 setState 방지).
 */
export function BulletDodge({
  seed,
  onResult,
  onEvent,
  autoStart = true,
  initialShowHitbox = false,
}: BulletDodgeProps): ReactElement {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<BulletDodgeGame | null>(null);
  const rendererRef = useRef<CanvasRenderer | null>(null);

  // 에셋 로딩 상태. 로딩 끝나야 게임 인스턴스 생성 진행.
  const [assetsReady, setAssetsReady] = useState(false);

  // HUD용 경량 state.
  const [hud, setHud] = useState<{
    remainingSec: number;
    currentPhase: number;
    maxPhase: number;
    isFinished: boolean;
  }>({
    remainingSec: 60,
    currentPhase: 1,
    maxPhase: 6,
    isFinished: false,
  });

  // 히트박스 토글 (개발용)
  const [showHitbox, setShowHitbox] = useState(initialShowHitbox);

  // 콜백을 ref로 잡아 Game 재생성을 유발하지 않게 함.
  const onResultRef = useRef(onResult);
  const onEventRef = useRef(onEvent);
  onResultRef.current = onResult;
  onEventRef.current = onEvent;

  // 에셋 로더를 ref에 보관 (effect 간 공유)
  const assetsRef = useRef<AssetLoader<GameAssetKey> | null>(null);

  // ============================================================
  //  에셋 로딩 (마운트 시 1회)
  // ============================================================

  useEffect(() => {
    let cancelled = false;
    const loader = new AssetLoader<GameAssetKey>(GAME_ASSETS);
    assetsRef.current = loader;

    loader.loadAll().then(() => {
      if (!cancelled) setAssetsReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // ============================================================
  //  게임 인스턴스 생성 (에셋 준비 완료 후)
  // ============================================================

  useEffect(() => {
    if (!assetsReady) return;
    const canvas = canvasRef.current;
    const assets = assetsRef.current;
    if (!canvas || !assets) return;

    const renderer = new CanvasRenderer(canvas, {
      assets,
      showHitbox,
    });
    const game = new BulletDodgeGame({
      ...(seed !== undefined && { seed }),
      onResult: (r: BulletDodgeResult) => onResultRef.current?.(r),
      onEvent: (e: BulletDodgeEvent) => onEventRef.current?.(e),
    });

    gameRef.current = game;
    rendererRef.current = renderer;

    if (autoStart) {
      game.startCountdown();
    }

    return () => {
      game.dispose();
      gameRef.current = null;
      rendererRef.current = null;
    };
    // showHitbox는 의존성에 넣지 않음 — 재생성 방지. 대신 아래 effect에서 반영.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetsReady, seed, autoStart]);

  // 히트박스 토글이 바뀌면 렌더러에 전달 (게임 재생성 없이)
  useEffect(() => {
    rendererRef.current?.setShowHitbox(showHitbox);
  }, [showHitbox]);

  // ============================================================
  //  게임 루프
  // ============================================================

  const tickAndRender = useCallback((dtSec: number) => {
    const game = gameRef.current;
    const renderer = rendererRef.current;
    if (!game || !renderer) return;

    game.tick(dtSec);
    const snapshot: GameSnapshot = game.getSnapshot();
    renderer.render(snapshot, dtSec);

    const isFinished = snapshot.phase === 'DEAD' || snapshot.phase === 'CLEARED';
    const nextRemaining = Math.ceil(snapshot.remainingSec * 10) / 10;
    setHud((prev) => {
      if (
        prev.remainingSec === nextRemaining &&
        prev.currentPhase === snapshot.currentPhase &&
        prev.maxPhase === snapshot.maxPhase &&
        prev.isFinished === isFinished
      ) {
        return prev;
      }
      return {
        remainingSec: nextRemaining,
        currentPhase: snapshot.currentPhase,
        maxPhase: snapshot.maxPhase,
        isFinished,
      };
    });
  }, []);

  // 에셋 준비되기 전에는 루프 돌릴 필요 없음
  useGameLoop(tickAndRender, assetsReady);

  // ============================================================
  //  재시작
  // ============================================================

  const handleRestart = useCallback(() => {
    const game = gameRef.current;
    if (!game) return;
    game.restart();
    game.startCountdown();
  }, []);

  // ============================================================
  //  렌더
  // ============================================================

  return (
    <div style={styles.root}>
      <div style={styles.hud}>
        <div>남은 시간: {hud.remainingSec.toFixed(1)}s</div>
        <div>Phase {hud.currentPhase} / {hud.maxPhase}</div>
        <label style={styles.toggleLabel}>
          <input
            type="checkbox"
            checked={showHitbox}
            onChange={(e) => setShowHitbox(e.target.checked)}
          />
          <span>히트박스 표시</span>
        </label>
      </div>

      <div style={styles.canvasWrapper}>
        <canvas
          ref={canvasRef}
          style={{
            ...styles.canvas,
            width: WORLD_WIDTH,
            height: WORLD_HEIGHT,
          }}
        />
        {!assetsReady && (
          <div style={styles.loadingOverlay}>에셋 로딩 중...</div>
        )}
      </div>

      {hud.isFinished && (
        <button type="button" onClick={handleRestart} style={styles.restartBtn}>
          다시 도전하기
        </button>
      )}
    </div>
  );
}

const styles = {
  root: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: 16,
    color: '#ffffff',
    fontFamily: 'Pretendard, sans-serif',
  },
  hud: {
    display: 'flex',
    gap: 24,
    fontSize: 16,
    fontVariantNumeric: 'tabular-nums' as const,
    alignItems: 'center',
  },
  toggleLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: 13,
    color: '#aaaaaa',
    cursor: 'pointer',
  },
  canvasWrapper: {
    position: 'relative' as const,
    display: 'inline-block',
  },
  canvas: {
    backgroundColor: '#000000',
    border: '2px solid #444444',
    boxShadow: '0 0 20px rgba(0, 0, 0, 0.5)',
    display: 'block',
  },
  loadingOverlay: {
    position: 'absolute' as const,
    inset: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    color: '#ffffff',
    fontSize: 20,
  },
  restartBtn: {
    padding: '12px 24px',
    fontSize: 18,
    fontWeight: 'bold' as const,
    backgroundColor: '#00ffcc',
    color: '#000000',
    border: 'none',
    borderRadius: 8,
    cursor: 'pointer',
  },
};
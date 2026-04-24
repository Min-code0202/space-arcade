import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { BulletDodgeGame } from '../core/BulletDodgeGame';
import type { GameSnapshot } from '../core/BulletDodgeGame';
import type { BulletDodgeEvent, BulletDodgeResult } from '../core/types';
import { CanvasRenderer } from '../render/CanvasRenderer';
import { AssetLoader } from '../render/AssetLoader';
import { GAME_ASSETS, type GameAssetKey } from '../render/assetRegistry';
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

  // 히트박스 표시 여부. 토글 UI는 제거됐고 prop으로만 제어 (개발 디버깅용).
  const showHitbox = initialShowHitbox;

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
      renderer.dispose();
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

    // 큰 dt(백그라운드 복귀, 탭 throttle 등)는 50ms 단위로 substep 분할.
    //   - 충돌 검출이 50ms 단위로 정확히 진행되어 "총알 통과" 버그 방지
    //   - 전체 진행 시간은 그대로 유지 → 멀티플레이 시간 정합성 보존
    //   - 게임이 끝나면(DEAD/CLEARED) 추가 step 불필요 → 즉시 break
    const MAX_STEP_SEC = 0.05;
    let remaining = dtSec;
    let snapshot: GameSnapshot = game.getSnapshot();
    while (remaining > 0) {
      const step = Math.min(remaining, MAX_STEP_SEC);
      game.tick(step);
      remaining -= step;
      snapshot = game.getSnapshot();
      if (snapshot.phase === 'DEAD' || snapshot.phase === 'CLEARED') break;
    }

    // 렌더는 마지막 한 번만 (background 시엔 어차피 안 그려짐)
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
      {/* 캔버스: 부모 크기에 맞춰 4:3 비율 유지하며 최대 확대.
          CanvasRenderer가 ResizeObserver로 internal 픽셀까지 동기화한다. */}
      <canvas ref={canvasRef} style={styles.canvas} />

      {/* HUD: 캔버스 위에 absolute 오버레이 (word-memory와 동일한 패턴) */}
      <div style={styles.hud}>
        <div>남은 시간: {hud.remainingSec.toFixed(1)}s</div>
        <div>Phase {hud.currentPhase} / {hud.maxPhase}</div>
      </div>

      {!assetsReady && <div style={styles.loadingOverlay}>에셋 로딩 중...</div>}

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
    position: 'relative' as const,
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0a0a0a',
    color: '#ffffff',
    fontFamily: 'Pretendard, sans-serif',
    overflow: 'hidden' as const,
  },
  canvas: {
    // 부모(root)의 빈 공간에서 4:3 비율 유지하며 최대 확대.
    // 가로/세로 어느 쪽이 더 좁아도 letterbox 형태로 들어맞음.
    maxWidth: '100%',
    maxHeight: '100%',
    aspectRatio: '4 / 3',
    backgroundColor: '#000000',
    display: 'block',
  },
  hud: {
    position: 'absolute' as const,
    top: 16,
    left: '50%',
    transform: 'translateX(-50%)',
    display: 'flex',
    gap: 24,
    padding: '8px 20px',
    background: 'rgba(0, 0, 0, 0.55)',
    borderRadius: 6,
    fontSize: 16,
    fontVariantNumeric: 'tabular-nums' as const,
    alignItems: 'center',
    pointerEvents: 'auto' as const,
    zIndex: 10,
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
    zIndex: 20,
  },
  restartBtn: {
    position: 'absolute' as const,
    bottom: 32,
    left: '50%',
    transform: 'translateX(-50%)',
    padding: '12px 24px',
    fontSize: 18,
    fontWeight: 'bold' as const,
    backgroundColor: '#00ffcc',
    color: '#000000',
    border: 'none',
    borderRadius: 8,
    cursor: 'pointer',
    zIndex: 10,
  },
};
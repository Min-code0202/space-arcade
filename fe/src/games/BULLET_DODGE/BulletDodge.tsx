import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { BulletDodgeGame } from './core/BulletDodgeGame';
import type { GameSnapshot } from './core/BulletDodgeGame';
import type { BulletDodgeEvent, BulletDodgeResult } from './core/types';
import { CanvasRenderer } from './render/CanvasRenderer';
import { AssetLoader } from './render/AssetLoader';
import { GAME_ASSETS, type GameAssetKey } from './render/assetRegistry';
import { GAME_DURATION_SEC, COUNTDOWN_START } from './core/constants';
import { useGameLoop } from './useGameLoop';
import { AudioManager } from './audio/AudioManager';
import { AUDIO_ASSETS } from './audio/audioRegistry';

/**
 * BulletDodge 컴포넌트의 외부 props.
 */
export interface BulletDodgeProps {
  /** 결정론 시드. 미지정 시 싱글플레이(nowFn() 사용). */
  seed?: number;
  /** 게임 종료 시 1회 호출. */
  onResult?: (result: BulletDodgeResult) => void;
  /** 페이즈 업, 사망 순간 등 게임 중 이벤트. */
  onEvent?: (event: BulletDodgeEvent) => void;
  /** 자동 시작 여부. true면 마운트 즉시 카운트다운 시작. */
  autoStart?: boolean;
  /** 히트박스 디버그 오버레이 초기 표시 여부. 개발 중 기본 true 권장. */
  initialShowHitbox?: boolean;
  /**
   * 게임 시작 절대 epoch ms (BE의 scheduledStartAt + 인트로 길이).
   * PLAYING 진입 시점이 이 값보다 늦으면 그 차이만큼 engine elapsedSec을 catch-up하여
   * 모든 클라이언트가 동일 wall-clock에 게임 종료. 미지정 시 catch-up 없음 (싱글 플레이).
   */
  gameStartsAtAbsolute?: number;
  /**
   * BE serverNow 기반 wall-clock 보정 함수. 모든 절대시각 비교는 이 함수로.
   * 미지정 시 nowFn() fallback (싱글 플레이 또는 보정 비활성).
   */
  getServerTime?: () => number;
}

/**
 * Bullet Dodge 미니게임 React 컴포넌트.
 *
 * [마운트 플로우]
 * 1. AssetLoader 생성 → loadAll() 대기
 * 2. 로드 완료되면 CanvasRenderer + BulletDodgeGame 생성
 * 3. autoStart면 카운트다운 시작
 *
 * [HUD 타이머 — wall-clock 방식]
 *   PLAYING 진입 시각을 한 번 잡고, 그 후엔 항상 (실제 경과시간) 기준으로 표시.
 *   사망/클리어 후에도 시간은 계속 흐른다 — 멀티플레이에서 모든 플레이어가
 *   같은 남은 시간을 보도록 보장하기 위함. 게임 로직(snapshot)의 시간과는 분리.
 */
export function BulletDodge({
  seed,
  onResult,
  onEvent,
  autoStart = true,
  initialShowHitbox = false,
  gameStartsAtAbsolute,
  getServerTime,
}: BulletDodgeProps): ReactElement {
  const nowFn = getServerTime ?? Date.now;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<BulletDodgeGame | null>(null);
  const rendererRef = useRef<CanvasRenderer | null>(null);

  // 에셋 로딩 상태. 로딩 끝나야 게임 인스턴스 생성 진행.
  const [assetsReady, setAssetsReady] = useState(false);

  // HUD용 경량 state. 남은 시간 1자리 소수만 표시.
  const [hud, setHud] = useState<{ remainingSec: number }>({
    remainingSec: GAME_DURATION_SEC,
  });

  // PLAYING 진입 시점 (performance.now). 사망/클리어와 무관하게 흐르는 wall-clock 기준점.
  // 게임 인스턴스 재생성 시 null로 리셋.
  const playStartTimeRef = useRef<number | null>(null);

  // 히트박스 표시 여부. 토글 UI는 제거됐고 prop으로만 제어 (개발 디버깅용).
  const showHitbox = initialShowHitbox;

  // 콜백을 ref로 잡아 Game 재생성을 유발하지 않게 함.
  const onResultRef = useRef(onResult);
  const onEventRef = useRef(onEvent);
  onResultRef.current = onResult;
  onEventRef.current = onEvent;

  // catch-up 비교용 절대시각도 ref로 (useCallback deps 안 늘리기 위함)
  const gameStartsAtAbsoluteRef = useRef(gameStartsAtAbsolute);
  gameStartsAtAbsoluteRef.current = gameStartsAtAbsolute;

  // 에셋 로더를 ref에 보관 (effect 간 공유)
  const assetsRef = useRef<AssetLoader<GameAssetKey> | null>(null);

  // AudioManager는 컴포넌트 lifetime 동안 유지 (게임 재시작/seed 변경에 무관).
  const audioRef = useRef<AudioManager | null>(null);

  // ============================================================
  //  AudioManager 초기화 (마운트 시 1회)
  // ============================================================
  useEffect(() => {
    audioRef.current = new AudioManager(
      AUDIO_ASSETS.bgm,
      AUDIO_ASSETS.hit,
      AUDIO_ASSETS.explode,
    );
    return () => {
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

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
      onResult: (r: BulletDodgeResult) => {
        onResultRef.current?.(r)
      },
      onEvent: (e: BulletDodgeEvent) => {
        // 사망: BGM 즉시 페이드아웃 + hit/explode SFX
        // 클리어: BGM 길게 페이드아웃 (성공 여운)
        if (e.type === 'died') {
          audioRef.current?.stopBgm(200);
          audioRef.current?.playDeath();
        } else if (e.type === 'cleared') {
          audioRef.current?.stopBgm(800);
        }
        onEventRef.current?.(e);
      },
    });

    gameRef.current = game;
    rendererRef.current = renderer;
    playStartTimeRef.current = null;

    if (autoStart) {
      game.startCountdown();
      // 새로고침 재합류 케이스 — gameStartsAtAbsolute(인트로 종료 시각)이 과거면
      // 그 차이만큼 elapsed로 catch-up. catchUpElapsed가 COUNTDOWN→PLAYING 강제 점프하므로
      // 3-2-1을 다시 보지 않고 현재 elapsedSec로 즉시 진입.
      const startsAt = gameStartsAtAbsolute;
      if (startsAt) {
        // canvas 마운트 시점 - 인트로 종료 시각. PLAYING은 그로부터 COUNTDOWN_START(3)초 뒤 시작.
        const elapsedSinceCanvasReady = (nowFn() - startsAt) / 1000;
        const lateBySec = elapsedSinceCanvasReady - COUNTDOWN_START;
        if (lateBySec > 0) {
          game.catchUpElapsed(lateBySec);
        }
      }
    }

    return () => {
      game.dispose();
      renderer.dispose();
      gameRef.current = null;
      rendererRef.current = null;
      playStartTimeRef.current = null;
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

    // PLAYING 진입 시 wall-clock 기준점 캡처. 이후 사망/클리어 무관하게 흐름.
    // 같은 시점에 BGM 시작 — 카운트다운까지 끝난 진짜 게임 시작 순간.
    if (playStartTimeRef.current === null && snapshot.phase === 'PLAYING') {
      playStartTimeRef.current = performance.now();
      audioRef.current?.playBgm();
      // 늦게 mount된 경우, 이 시점은 이미 절대 시작 시각보다 뒤. 지연된 만큼
      // engine elapsedSec를 미리 더해 모든 클라이언트가 동일 wall-clock에 종료하도록 catch-up.
      const startsAt = gameStartsAtAbsoluteRef.current;
      if (startsAt) {
        const lateBySec = (nowFn() - startsAt) / 1000;
        if (lateBySec > 0) {
          gameRef.current?.catchUpElapsed(lateBySec);
        }
      }
    }
    let displayRemainingSec: number;
    // PLAYING 이후 HUD 남은 시간은 절대 wall-clock 기준으로 계산해야 새로고침 후에도
    // 다른 플레이어와 동일한 타이머를 표시. (mount 시점에 playStartTime을 잡으면
    // 새로고침 후 60초 새로 시작되는 버그)
    const startsAtAbs = gameStartsAtAbsoluteRef.current;
    if (
      startsAtAbs &&
      (snapshot.phase === 'PLAYING' ||
        snapshot.phase === 'DEAD' ||
        snapshot.phase === 'CLEARED')
    ) {
      // gameStartsAtAbsolute는 인트로 종료 시각. 카운트다운 3초 후가 실제 PLAYING 시작.
      const playStartAbs = startsAtAbs + COUNTDOWN_START * 1000;
      const elapsedSec = Math.max(0, (nowFn() - playStartAbs) / 1000);
      displayRemainingSec = Math.max(0, GAME_DURATION_SEC - elapsedSec);
    } else if (playStartTimeRef.current !== null) {
      const elapsedSec = (performance.now() - playStartTimeRef.current) / 1000;
      displayRemainingSec = Math.max(0, GAME_DURATION_SEC - elapsedSec);
    } else {
      // 카운트다운 단계 등 PLAYING 진입 전엔 게임 스냅샷 값 사용
      displayRemainingSec = snapshot.remainingSec;
    }

    const nextRemaining = Math.ceil(displayRemainingSec * 10) / 10;
    setHud((prev) => (prev.remainingSec === nextRemaining ? prev : { remainingSec: nextRemaining }));
  }, []);

  // 에셋 준비되기 전에는 루프 돌릴 필요 없음
  useGameLoop(tickAndRender, assetsReady);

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
      </div>

      {!assetsReady && <div style={styles.loadingOverlay}>에셋 로딩 중...</div>}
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
    // 부모(셸 16:9 letterbox)를 가득 채움.
    // 게임 월드(4:3)는 CanvasRenderer가 내부에서 가운데 정렬 + uniform scale로 그림.
    // 캔버스의 16:9와 게임 월드의 4:3 사이 빈 공간(좌우)은 배경 그라디언트로 채워짐.
    width: '100%',
    height: '100%',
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
};

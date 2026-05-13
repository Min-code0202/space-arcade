import { useEffect, useRef } from "react";
import type { BlockType } from "./core/types";
import {
  BOMB_SHAKE_PX,
  KEY_MAP,
  SHAKE_DURATION_MS,
} from "./core/constants";
import type { GameState } from "./core/GameState";
import type { ParticleSystem } from "./core/ParticleSystem";
import { blockParticleColor, type CanvasRenderer } from "./render/CanvasRenderer";
import type { AudioManager } from "./audio/AudioManager";

/**
 * 매 프레임 루프 + 키 입력.
 *
 * 책임:
 *  1. RAF — visualDepth lerp, 입자 tick, draw.
 *  2. keydown — A/D/S 입력 GameState로 전달.
 *  3. 파괴/플래시 이벤트는 delayMs 만큼 미뤘다가 입자/플래시 spawn → 시각적 chain wave.
 */
export function useGameLoop(opts: {
  enabled: boolean;
  state: GameState;
  renderer: CanvasRenderer | null;
  particles: ParticleSystem;
  audio?: AudioManager | null;
}): void {
  const { enabled, state, renderer, particles, audio } = opts;
  const lastFrameRef = useRef<number>(0);
  const pendingParticlesRef = useRef<Array<{
    col: number; depth: number; type: BlockType; bomb: boolean; spawnAt: number;
  }>>([]);
  const pendingFlashesRef = useRef<Array<{
    col: number; depth: number; big: boolean; spawnAt: number;
  }>>([]);

  // 키 입력
  useEffect(() => {
    if (!enabled) return;

    const isMapped = (code: string, list: readonly string[]) => list.includes(code);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const isGameKey =
        isMapped(e.code, KEY_MAP.left) ||
        isMapped(e.code, KEY_MAP.right) ||
        isMapped(e.code, KEY_MAP.drill);
      // 첫 게임 키 입력으로 autoplay 잠금 해제 — BGM이 preload race로 막혀있었다면 여기서 시작됨.
      if (isGameKey && audio) audio.unlockOnUserGesture();
      if (isMapped(e.code, KEY_MAP.left)) {
        state.moveLeft(performance.now());
      } else if (isMapped(e.code, KEY_MAP.right)) {
        state.moveRight(performance.now());
      } else if (isMapped(e.code, KEY_MAP.drill)) {
        state.drillDown(performance.now());
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [enabled, state, audio]);

  // RAF 루프
  useEffect(() => {
    if (!enabled || !renderer) return;
    let raf = 0;
    lastFrameRef.current = performance.now();
    pendingParticlesRef.current = [];
    pendingFlashesRef.current = [];

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      state.tickVisuals(dt);

      // 1. 파괴/플래시 이벤트를 pending에 누적 (delayMs → spawnAt)
      for (const ev of state.drainDestructionEvents()) {
        pendingParticlesRef.current.push({
          col: ev.col,
          depth: ev.depth,
          type: ev.type,
          bomb: ev.bomb,
          spawnAt: now + ev.delayMs,
        });
        // 사운드는 delay 없이 즉시 — 시각 효과(particle)는 delay되지만 청각 피드백은 빠를수록 좋음
        if (audio) playSfxFor(audio, ev.type, ev.bomb);
      }
      for (const fe of state.drainFlashEvents()) {
        pendingFlashesRef.current.push({
          col: fe.col,
          depth: fe.depth,
          big: fe.big,
          spawnAt: now + fe.delayMs,
        });
      }

      // 2. 만기된 pending을 입자/플래시로 변환 (chain wave)
      const remainingParticles: typeof pendingParticlesRef.current = [];
      for (const p of pendingParticlesRef.current) {
        if (p.spawnAt <= now) {
          particles.spawn(p.col, p.depth, blockParticleColor(p.type), now, p.bomb ? 10 : undefined);
        } else {
          remainingParticles.push(p);
        }
      }
      pendingParticlesRef.current = remainingParticles;

      const remainingFlashes: typeof pendingFlashesRef.current = [];
      for (const f of pendingFlashesRef.current) {
        if (f.spawnAt <= now) {
          particles.spawnFlash(f.col, f.depth, f.big ? "#ffb060" : "#ffe7a8", now, f.big);
        } else {
          remainingFlashes.push(f);
        }
      }
      pendingFlashesRef.current = remainingFlashes;

      if (state.consumeShake()) {
        renderer.triggerShake(SHAKE_DURATION_MS, BOMB_SHAKE_PX, now);
      }

      particles.tick(now, dt);
      renderer.draw(state, particles, now);

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [enabled, renderer, state, particles, audio]);
}

/**
 * 블록 종류 + 폭탄 연쇄 여부에 따라 적절한 SFX 트리거.
 * - BOMB / 폭탄 연쇄 → bomb (한 번에 큰 소리 한 번이 좋아 첫 ev에만 — 단순화: 매번 호출하되 짧고 겹쳐도 OK)
 * - MAGMA → magma
 * - HARD → hard
 * - SAND → cluster (sand는 모두 cluster로 묶여 파괴되므로)
 * - 그 외(DIRT/ROCK) → drill (3 variant 라운드 로빈)
 */
function playSfxFor(audio: AudioManager, type: BlockType, fromBomb: boolean): void {
  if (fromBomb || type === "BOMB") {
    audio.playBomb();
    return;
  }
  switch (type) {
    case "MAGMA":   audio.playMagma(); return;
    case "HARD":    audio.playHard(); return;
    case "SAND":    audio.playCluster(); return;
    case "DIRT":
    case "ROCK":
    default:        audio.playDrill(); return;
  }
}

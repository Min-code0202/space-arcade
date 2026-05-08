// ─────────────────────────────────────────────────────────────────────────────
// FrogHopGame — 캔버스 게임 본체 (수영 모델).
//
// 입력:
//   - ↑ keydown: 수영 토글 (시작/정지)
//   - ← keydown/keyup: leftHeld 갱신 (꾹 누르고 있는 동안 col 부드럽게 좌)
//   - → keydown/keyup: rightHeld 갱신
//
// 라이프사이클:
//   1) 에셋 로드 후 initGame → row 생성 + 출발 stone 위 착지 상태.
//   2) playStartAt 도달 → markPlayStart → 50초 타이머.
//   3) updateTick은 startedAtPerf == null이면 흐름/충돌 skip.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useMemo, useRef, useState } from "react";
import {
  createInitialState,
  initGame,
  markPlayStart,
  setDownHeld,
  setLeftHeld,
  setRightHeld,
  setUpHeld,
  updateTick,
} from "./core/gameState";
import { SeededRandom } from "./core/SeededRandom";
import { DESIGN_H, DESIGN_W, PLAY_MS } from "./core/constants";
import type { GamePhase, GameState } from "./core/types";
import type { RankEntry } from "../../types/game";
import { AssetLoader } from "./render/AssetLoader";
import { FROG_HOP_ASSETS, type FrogHopAssetKey } from "./render/assetRegistry";
import { renderFrame } from "./render/canvasRenderer";
import { GameHud } from "./components/GameHud";
import { ReadyOverlay } from "./components/ReadyOverlay";

interface Props {
  seed: number;
  phase: GamePhase; // "ready" | "play"
  playStartAt: number;
  // play phase 길이(ms). 일반 PLAY_MS=60000. dev에선 단축 가능.
  playDurationMs?: number;
  liveRanking?: RankEntry[];
  myNickname?: string;
  onPlayEnd: (bestScore: number) => void;
  onScoreTick?: (snapshot: {
    score: number;
    bestScore: number;
    row: number;
  }) => void;
}

export function FrogHopGame({
  seed,
  phase,
  playStartAt,
  playDurationMs = PLAY_MS,
  liveRanking,
  myNickname,
  onPlayEnd,
  onScoreTick,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const rng = useMemo(() => new SeededRandom(seed), [seed]);

  const loaderRef = useRef<AssetLoader<FrogHopAssetKey> | null>(null);
  const [assetsReady, setAssetsReady] = useState(false);
  if (loaderRef.current === null) {
    loaderRef.current = new AssetLoader(FROG_HOP_ASSETS);
  }
  useEffect(() => {
    loaderRef.current!.loadAll().then(() => setAssetsReady(true));
  }, []);

  const stateRef = useRef<GameState>(createInitialState());

  const [hudSnap, setHudSnap] = useState<{
    score: number;
    best: number;
    remaining: number;
  }>({ score: 0, best: 0, remaining: playDurationMs / 1000 });

  const onPlayEndedRef = useRef(false);
  const initedRef = useRef(false);
  const playMarkedRef = useRef(false);

  useEffect(() => {
    if (!assetsReady) return;
    if (initedRef.current) return;
    initedRef.current = true;
    initGame(stateRef.current, rng, performance.now());
  }, [assetsReady, rng]);

  useEffect(() => {
    if (!assetsReady) return;
    if (playMarkedRef.current) return;
    const startNow = () => {
      if (playMarkedRef.current) return;
      playMarkedRef.current = true;
      markPlayStart(stateRef.current, performance.now());
    };
    const remaining = playStartAt - Date.now();
    if (remaining <= 0) {
      startNow();
      return;
    }
    const t = setTimeout(startNow, remaining);
    return () => clearTimeout(t);
  }, [assetsReady, playStartAt]);

  useEffect(() => {
    if (!assetsReady) return;
    let rafId = 0;
    let lastHudUpdate = 0;
    const loop = () => {
      const now = performance.now();
      const state = stateRef.current;
      updateTick(state, rng, now);

      if (
        !onPlayEndedRef.current &&
        state.startedAtPerf != null &&
        now - state.startedAtPerf >= playDurationMs
      ) {
        onPlayEndedRef.current = true;
        onPlayEnd(state.bestScore);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, DESIGN_W, DESIGN_H);
          renderFrame({
            ctx,
            state,
            loader: loaderRef.current!,
            perfNow: now,
          });
        }
      }

      if (now - lastHudUpdate > 100) {
        lastHudUpdate = now;
        const remaining =
          state.startedAtPerf == null
            ? playDurationMs / 1000
            : Math.max(
                0,
                Math.ceil(
                  (playDurationMs - (now - state.startedAtPerf)) / 1000,
                ),
              );
        setHudSnap({
          score: state.score,
          best: state.bestScore,
          remaining,
        });
        onScoreTick?.({
          score: state.score,
          bestScore: state.bestScore,
          row: state.highestRow,
        });
      }

      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [assetsReady, rng, onPlayEnd, onScoreTick, playDurationMs]);

  // 키 입력 — play phase에서만. 모든 방향키 hold 모델 (keydown=시작, keyup=종료).
  useEffect(() => {
    if (phase !== "play") return;
    const isUp = (k: string) => k === "ArrowUp" || k === "w" || k === "W";
    const isDown = (k: string) => k === "ArrowDown" || k === "s" || k === "S";
    const isLeft = (k: string) => k === "ArrowLeft" || k === "a" || k === "A";
    const isRight = (k: string) =>
      k === "ArrowRight" || k === "d" || k === "D";

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key;
      if (!(isUp(k) || isDown(k) || isLeft(k) || isRight(k))) return;
      e.preventDefault();
      if (e.repeat) return; // 반복 keydown 무시 — keyup까지 hold 유지.
      if (isUp(k)) setUpHeld(stateRef.current, true);
      else if (isDown(k)) setDownHeld(stateRef.current, true);
      else if (isLeft(k)) setLeftHeld(stateRef.current, true);
      else if (isRight(k)) setRightHeld(stateRef.current, true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key;
      if (isUp(k)) setUpHeld(stateRef.current, false);
      else if (isDown(k)) setDownHeld(stateRef.current, false);
      else if (isLeft(k)) setLeftHeld(stateRef.current, false);
      else if (isRight(k)) setRightHeld(stateRef.current, false);
    };
    // 창 비활성/blur 시 hold 해제 (안 그러면 키 stuck).
    const onBlur = () => {
      setUpHeld(stateRef.current, false);
      setDownHeld(stateRef.current, false);
      setLeftHeld(stateRef.current, false);
      setRightHeld(stateRef.current, false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [phase, rng]);

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        background: "#0c1c2c",
        overflow: "hidden",
      }}
    >
      <canvas
        ref={canvasRef}
        width={DESIGN_W}
        height={DESIGN_H}
        style={{
          width: "100%",
          height: "100%",
          display: "block",
          imageRendering: "pixelated",
        }}
      />
      {phase === "play" && (
        <GameHud
          remainingSec={hudSnap.remaining}
          currentScore={hudSnap.score}
          bestScore={hudSnap.best}
          liveRanking={liveRanking}
          myNickname={myNickname}
        />
      )}
      {phase === "ready" && (
        <>
          <GameHud
            remainingSec={playDurationMs / 1000}
            currentScore={0}
            bestScore={0}
            blinkInfo
            liveRanking={liveRanking}
            myNickname={myNickname}
          />
          <ReadyOverlay startAt={playStartAt} />
        </>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// FrogHopGame — 캔버스 게임 본체.
//
// 외부 phase 관리는 App.tsx가 한다. 여기서는 ready/play 두 phase만 알면 됨:
//   - ready: 캔버스에 출발 줄(stone)을 그려두고 카운트다운 표시 (입력 차단).
//   - play : 입력 받으며 50초 진행. 끝나면 onPlayEnd(bestScore) 호출.
//
// 라이프사이클:
//   1) 에셋 로드 후 initGame 호출 → row 생성 + 캐릭터를 stone 위에 위치 (ready phase 시각).
//   2) playStartAt 도달 → markPlayStart(state, perfNow) 호출 → 50초 타이머 시작.
//   3) updateTick은 startedAtPerf == null이면 캐릭터 영향 로직 skip.
//
// canvas는 1280x720 design 기준. 부모가 16:9 컨테이너 안에 transform: scale로 맞춘다.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useMemo, useRef, useState } from "react";
import {
  createInitialState,
  initGame,
  isPlayElapsed,
  markPlayStart,
  tryJump,
  updateTick,
} from "./core/gameState";
import { SeededRandom } from "./core/SeededRandom";
import { DESIGN_H, DESIGN_W, PLAY_MS } from "./core/constants";
import type { GamePhase, GameState, JumpDir } from "./core/types";
import { AssetLoader } from "./render/AssetLoader";
import { FROG_HOP_ASSETS, type FrogHopAssetKey } from "./render/assetRegistry";
import { renderFrame } from "./render/canvasRenderer";
import { GameHud } from "./components/GameHud";
import { ReadyOverlay } from "./components/ReadyOverlay";

interface Props {
  seed: number;
  phase: GamePhase; // "ready" | "play" — info/result는 App에서 처리
  // play 시작 절대시각 (epoch ms). markPlayStart 트리거.
  playStartAt: number;
  onPlayEnd: (bestScore: number) => void;
  onScoreTick?: (snapshot: {
    score: number;
    bestScore: number;
    combo: number;
    row: number;
  }) => void;
}

export function FrogHopGame({
  seed,
  phase,
  playStartAt,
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
  }>({ score: 0, best: 0, remaining: PLAY_MS / 1000 });

  const onPlayEndedRef = useRef(false);
  const initedRef = useRef(false);
  const playMarkedRef = useRef(false);

  // 에셋 로드 직후 initGame — ready phase에서도 출발 stone이 보이도록.
  useEffect(() => {
    if (!assetsReady) return;
    if (initedRef.current) return;
    initedRef.current = true;
    initGame(stateRef.current, rng, performance.now());
  }, [assetsReady, rng]);

  // playStartAt 도달 → markPlayStart로 50초 타이머 시작.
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

  // RAF 루프 — ready/play 둘 다 RAF 진행. updateTick 자체가 startedAtPerf 가드.
  useEffect(() => {
    if (!assetsReady) return;
    let rafId = 0;
    let lastHudUpdate = 0;
    const loop = () => {
      const now = performance.now();
      const state = stateRef.current;
      updateTick(state, rng, now);

      if (!onPlayEndedRef.current && isPlayElapsed(state, now)) {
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
            ? PLAY_MS / 1000
            : Math.max(
                0,
                Math.ceil((PLAY_MS - (now - state.startedAtPerf)) / 1000),
              );
        setHudSnap({
          score: state.score,
          best: state.bestScore,
          remaining,
        });
        onScoreTick?.({
          score: state.score,
          bestScore: state.bestScore,
          combo: state.combo,
          row: state.highestRow,
        });
      }

      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [assetsReady, rng, onPlayEnd, onScoreTick]);

  useEffect(() => {
    if (phase !== "play") return;
    const onKey = (e: KeyboardEvent) => {
      const dir = mapKeyToDir(e.key);
      if (!dir) return;
      e.preventDefault();
      if (e.repeat) return;
      tryJump(stateRef.current, dir, performance.now(), rng);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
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
        />
      )}
      {phase === "ready" && (
        <>
          <GameHud
            remainingSec={PLAY_MS / 1000}
            currentScore={0}
            bestScore={0}
            blinkInfo
          />
          <ReadyOverlay startAt={playStartAt} />
        </>
      )}
    </div>
  );
}

function mapKeyToDir(key: string): JumpDir | null {
  switch (key) {
    case "ArrowUp":
    case "w":
    case "W":
      return "FWD";
    case "ArrowDown":
    case "s":
    case "S":
      return "BACK";
    case "ArrowLeft":
    case "a":
    case "A":
      return "LEFT";
    case "ArrowRight":
    case "d":
    case "D":
      return "RIGHT";
    default:
      return null;
  }
}

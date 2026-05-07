// ─────────────────────────────────────────────────────────────────────────────
// FrogHopGame — 캔버스 게임 본체.
//
// 외부 phase 관리는 App.tsx가 한다. 여기서는 ready/play 두 phase만 알면 됨:
//   - ready: 캔버스에 출발 줄만 그려둔 상태로 카운트다운 표시 (입력 차단)
//   - play : 입력 받으며 50초 진행. 끝나면 onPlayEnd(bestScore) 호출.
//
// canvas는 1280x720 design 기준. 부모가 16:9 컨테이너 안에 transform: scale로 맞춘다.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useMemo, useRef, useState } from "react";
import {
  createInitialState,
  isPlayElapsed,
  startGame,
  tryJump,
  updateTick,
} from "./core/gameState";
import { SeededRandom } from "./core/SeededRandom";
import { DESIGN_H, DESIGN_W } from "./core/constants";
import type { GamePhase, GameState, JumpDir } from "./core/types";
import { AssetLoader } from "./render/AssetLoader";
import { FROG_HOP_ASSETS, type FrogHopAssetKey } from "./render/assetRegistry";
import { renderFrame } from "./render/canvasRenderer";
import { GameHud } from "./components/GameHud";
import { ReadyOverlay } from "./components/ReadyOverlay";

interface Props {
  seed: number;
  phase: GamePhase; // "ready" | "play" — info/result는 App에서 처리
  // play 시작 절대시각 (epoch ms). ready overlay 카운트다운 + RAF 시작 트리거.
  playStartAt: number;
  onPlayEnd: (bestScore: number) => void;
  onScoreTick?: (snapshot: { score: number; bestScore: number; combo: number; row: number }) => void;
}

export function FrogHopGame({
  seed,
  phase,
  playStartAt,
  onPlayEnd,
  onScoreTick,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // RNG는 매치 동안 고정. seed 바뀌면 새로 만든다.
  const rng = useMemo(() => new SeededRandom(seed), [seed]);

  // 에셋 로더 — 모든 이미지 로드 후에만 RAF 시작.
  const loaderRef = useRef<AssetLoader<FrogHopAssetKey> | null>(null);
  const [assetsReady, setAssetsReady] = useState(false);
  if (loaderRef.current === null) {
    loaderRef.current = new AssetLoader(FROG_HOP_ASSETS);
  }
  useEffect(() => {
    loaderRef.current!.loadAll().then(() => setAssetsReady(true));
  }, []);

  // 게임 상태 — 매 프레임 mutate. ref로 보관해 React 재렌더 트리거 안 함.
  const stateRef = useRef<GameState>(createInitialState());

  // HUD 표시용 — useState로 60fps 그대로 재렌더하면 무거우므로 100ms throttled.
  const [hudSnap, setHudSnap] = useState<{
    score: number;
    best: number;
    combo: number;
    remaining: number;
  }>({ score: 0, best: 0, combo: 0, remaining: 50 });

  const onPlayEndedRef = useRef(false);
  const startedRef = useRef(false);

  // play 시작 시각이 도래하면 startGame 호출. 이미 도래했으면 즉시.
  useEffect(() => {
    if (!assetsReady) return;
    if (phase !== "play") return;
    if (startedRef.current) return;
    const startNow = () => {
      startedRef.current = true;
      startGame(stateRef.current, rng, performance.now());
    };
    const remaining = playStartAt - Date.now();
    if (remaining <= 0) {
      startNow();
      return;
    }
    const t = setTimeout(startNow, remaining);
    return () => clearTimeout(t);
  }, [assetsReady, phase, playStartAt, rng]);

  // RAF 루프
  useEffect(() => {
    if (!assetsReady) return;
    if (phase === "info") return; // info에서는 캔버스도 안 그림 (App에서 가림)
    let rafId = 0;
    let lastHudUpdate = 0;
    const loop = () => {
      const now = performance.now();
      const state = stateRef.current;
      // play phase — 입력/충돌/흐름 진행. ready phase — startGame 안 한 상태로 정적 렌더만.
      if (phase === "play" && state.startedAtPerf != null) {
        updateTick(state, rng, now);

        // 50초 만료 체크 → onPlayEnd 1회 호출.
        if (!onPlayEndedRef.current && isPlayElapsed(state, now)) {
          onPlayEndedRef.current = true;
          onPlayEnd(state.bestScore);
        }
      }

      // 렌더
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

      // HUD 업데이트 (100ms throttle)
      if (now - lastHudUpdate > 100) {
        lastHudUpdate = now;
        const remaining =
          state.startedAtPerf == null
            ? 50
            : Math.max(
                0,
                Math.ceil((50_000 - (now - state.startedAtPerf)) / 1000),
              );
        setHudSnap({
          score: state.score,
          best: state.bestScore,
          combo: state.combo,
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
  }, [assetsReady, phase, rng, onPlayEnd, onScoreTick]);

  // 키보드 입력 — play phase에서만.
  useEffect(() => {
    if (phase !== "play") return;
    const onKey = (e: KeyboardEvent) => {
      const dir = mapKeyToDir(e.key);
      if (!dir) return;
      e.preventDefault();
      if (e.repeat) return; // 키 홀드 무시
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
      {/* HUD — phase=play에서만 표시. ready 때는 캔버스 위 ReadyOverlay만. */}
      {phase === "play" && (
        <GameHud
          remainingSec={hudSnap.remaining}
          currentScore={hudSnap.score}
          bestScore={hudSnap.best}
          combo={hudSnap.combo}
        />
      )}
      {phase === "ready" && (
        <>
          <GameHud
            remainingSec={50}
            currentScore={0}
            bestScore={0}
            combo={0}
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

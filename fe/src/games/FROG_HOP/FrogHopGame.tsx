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
  tryJump,
  updateTick,
} from "./core/gameState";
import { SeededRandom } from "./core/SeededRandom";
import { DESIGN_H, DESIGN_W, PLAY_MS } from "./core/constants";
import type { GamePhase, GameState } from "./core/types";
import type { RankEntry } from "../../types/game";
import { AssetLoader } from "./render/AssetLoader";
import {
  FROG_HOP_ASSETS,
  FROG_HOP_AUDIO,
  type FrogHopAssetKey,
} from "./render/assetRegistry";
import { renderFrame } from "./render/canvasRenderer";
import { GameHud } from "./components/GameHud";
import { ReadyOverlay } from "./components/ReadyOverlay";

interface Props {
  seed: number;
  phase: GamePhase; // "ready" | "play"
  playStartAt: number;
  // play phase 길이(ms). 일반 PLAY_MS=60000. dev에선 단축 가능.
  playDurationMs?: number;
  // true면 RAF 정지 → 캔버스가 마지막 frame에서 멈춤. result phase에 사용.
  frozen?: boolean;
  liveRanking?: RankEntry[];
  myNickname?: string;
  onPlayEnd: (bestScore: number) => void;
  onScoreTick?: (snapshot: {
    score: number;
    bestScore: number;
    row: number;
    goldenActive: boolean;
  }) => void;
}

export function FrogHopGame({
  seed,
  phase,
  playStartAt,
  playDurationMs = PLAY_MS,
  frozen = false,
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
    initGame(stateRef.current, rng, performance.now(), seed);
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

      // 이미 종료된 후엔 즉시 정지 (안전망 — 보통 도달 직후 종료 분기로 진입).
      if (onPlayEndedRef.current) return;

      // 게임 종료 시점 도달 — onPlayEnd만 호출하고 점수 갱신은 멈추되, 마지막 frame 의
      // canvas/HUD는 정상 렌더 후 다음 frame부터 RAF 종료. 이전엔 즉시 return 해서
      // 마지막 frame canvas가 안 그려져 freeze 와 React 재렌더가 동시에 일어나며 잠깐 멈춤
      // 인상 발생. 점수 freeze 는 updateTick skip으로 보장.
      let justEnded = false;
      if (
        state.startedAtPerf != null &&
        now - state.startedAtPerf >= playDurationMs
      ) {
        onPlayEndedRef.current = true;
        onPlayEnd(state.bestScore);
        justEnded = true;
      }

      // 점수/상태 갱신은 종료 frame 부터 skip — 0초 후 점수 누적 방지.
      if (!justEnded) {
        updateTick(state, rng, now);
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
          goldenActive: now < state.goldenUntil,
        });
      }

      // 종료 frame 의 canvas/HUD 는 정상 렌더 후 다음 frame 부터 RAF 멈춤.
      if (!justEnded) {
        rafId = requestAnimationFrame(loop);
      }
    };
    // frozen=true면 RAF 안 시작 → 캔버스가 마지막 그려진 frame에서 정지.
    // result phase에서 악어/lotus/카메라 모두 멈추는 효과.
    if (frozen) {
      // 부모(App)가 phase=result 로 전환해 frozen=true 가 들어오는 타이밍이 RAF 안의
      // `now >= playEnd` 검사보다 먼저 발화할 수 있음. 그 케이스에서 onPlayEnd 누락 →
      // 최종 ResultBoard 가 finalScore=0 으로 마운트되는 버그. 여기서 마지막 한 번 보장.
      if (!onPlayEndedRef.current && stateRef.current.startedAtPerf != null) {
        onPlayEndedRef.current = true;
        onPlayEnd(stateRef.current.bestScore);
      }
      return;
    }
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [assetsReady, rng, onPlayEnd, onScoreTick, playDurationMs, frozen]);

  // 키 입력 — play phase에서만. 모든 방향키 hold 모델 (keydown=시작, keyup=종료).
  useEffect(() => {
    if (phase !== "play") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key;
      let dir: "FWD" | "BACK" | "LEFT" | "RIGHT" | null = null;
      if (k === "ArrowUp" || k === "w" || k === "W") dir = "FWD";
      else if (k === "ArrowDown" || k === "s" || k === "S") dir = "BACK";
      else if (k === "ArrowLeft" || k === "a" || k === "A") dir = "LEFT";
      else if (k === "ArrowRight" || k === "d" || k === "D") dir = "RIGHT";
      if (!dir) return;
      e.preventDefault();
      if (e.repeat) return; // 반복 keydown 무시 — 한 누름 = 한 칸 점프
      // 게임 종료 즉시 입력 차단 — phase=result 가 부모에서 들어오기까지 1~수 frame 지연
      // 사이에 키 누른 점프가 점수에 반영되어 BE 최종 랭킹과 어긋나는 케이스 방지.
      if (onPlayEndedRef.current) return;
      const before = stateRef.current.jump;
      tryJump(stateRef.current, dir, performance.now(), rng);
      // tryJump가 성공해서 새 jump 만든 경우만 효과음 재생 (debounce/이미 점프 중이면 skip).
      if (before == null && stateRef.current.jump != null) {
        try {
          const sfx = new Audio(FROG_HOP_AUDIO.jump);
          sfx.volume = 0.95;
          sfx.play().catch(() => {});
        } catch {
          /* noop */
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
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
      {phase === "ready" && !frozen && (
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

import { useEffect, useRef, useState, type ReactElement } from "react";
import { CanvasRenderer } from "./render/CanvasRenderer";
import { GameState } from "./core/GameState";
import { ParticleSystem } from "./core/ParticleSystem";
import { useGameLoop } from "./useGameLoop";
import {
  DEPTH_REPORT_INTERVAL_MS,
  GAME_DURATION_SEC,
} from "./core/constants";
import type { DrillDownResult } from "./core/types";
import { RankingSidebar, type RankingEntry } from "./components/RankingSidebar";
import { AudioManager } from "./audio/AudioManager";
import { SpriteLoader } from "./render/SpriteLoader";
import { SPRITE_ASSETS } from "./render/spriteRegistry";

/**
 * 실제 굴착 게임 화면.
 *
 * 레이아웃: 풀스크린이 아님 — 중앙에 세로 비율 게임 윈도우 + 오른쪽 사이드바.
 * 부모 컨테이너 안에서 fit-한 크기로 letterbox.
 *
 * 책임:
 *  - seed로 GameState/Renderer/Particles 생성
 *  - useGameLoop으로 입력+RAF 연결
 *  - 60초 후 onResult 발화
 *  - onProgress 주어지면 깊이 보고
 *  - 사이드바에 자기 + (개발 모드시) mock 다른 플레이어 표시
 */
interface DrillDownProps {
  seed: number;
  myNickname?: string;
  onResult: (result: DrillDownResult) => void;
  gameStartsAtAbsolute?: number;
  onProgress?: (depth: number) => void;
  /** 외부에서 라이브 랭킹 주입 (옵션). 없으면 자기 자신만 표시. dev 모드면 mock 추가. */
  liveRanking?: RankingEntry[];
}

export function DrillDown({
  seed,
  myNickname = "나",
  onResult,
  gameStartsAtAbsolute,
  onProgress,
  liveRanking,
}: DrillDownProps): ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [renderer, setRenderer] = useState<CanvasRenderer | null>(null);
  const [state] = useState(() => new GameState(seed));
  const [particles] = useState(() => new ParticleSystem());
  const [phase, setPhase] = useState<"WAITING" | "PLAYING" | "ENDED">(
    gameStartsAtAbsolute ? "WAITING" : "PLAYING",
  );

  // 오디오 매니저 — 마운트 시 1회 생성. 컴포넌트 unmount 시 dispose.
  const [audio] = useState(() => new AudioManager());
  useEffect(() => () => audio.dispose(), [audio]);

  // 스프라이트 로더 — preload 시작. 로드 후 renderer에 주입.
  const [sprites] = useState(() => new SpriteLoader(SPRITE_ASSETS));
  useEffect(() => {
    sprites.loadAll();
  }, [sprites]);

  // 게임 윈도우(canvas 영역) 크기를 부모 박스에 맞춰 동적 조정.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const r = new CanvasRenderer(canvas);
    const update = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      r.resize(parent.clientWidth, parent.clientHeight);
    };
    update();
    setRenderer(r);
    const ro = new ResizeObserver(update);
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    return () => ro.disconnect();
  }, []);

  // 스프라이트 로드 완료 후 renderer에 주입. renderer가 그릴 때 자동으로 sprite 사용.
  useEffect(() => {
    if (!renderer) return;
    let cancelled = false;
    sprites.loadAll().then(() => {
      if (cancelled) return;
      renderer.setPlayerSprites({
        idle:          sprites.get("playerIdle"),
        drillingDown:  sprites.get("playerDrillingDown"),
        drillingSide1: sprites.get("playerDrillingSide1"),
        drillingSide2: sprites.get("playerDrillingSide2"),
        falling:       sprites.get("playerFalling"),
        stunned:       sprites.get("playerStunned"),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [renderer, sprites]);

  useEffect(() => {
    if (phase !== "WAITING" || !gameStartsAtAbsolute) return;
    const delay = gameStartsAtAbsolute - Date.now();
    if (delay <= 0) {
      setPhase("PLAYING");
      return;
    }
    const t = window.setTimeout(() => setPhase("PLAYING"), delay);
    return () => window.clearTimeout(t);
  }, [phase, gameStartsAtAbsolute]);

  useEffect(() => {
    if (phase !== "PLAYING") return;
    audio.playBgm();
    const t = window.setTimeout(() => {
      setPhase("ENDED");
      audio.stopBgm();
      audio.playRoundEnd();
      onResult(state.toResult(true));
    }, GAME_DURATION_SEC * 1000);
    return () => window.clearTimeout(t);
  }, [phase, state, onResult, audio]);

  useGameLoop({
    enabled: phase === "PLAYING",
    state,
    renderer,
    particles,
    audio,
  });

  useEffect(() => {
    if (phase !== "PLAYING" || !onProgress) return;
    let lastReported = -1;
    const id = window.setInterval(() => {
      const d = state.depth;
      if (d === lastReported) return;
      lastReported = d;
      onProgress(d);
    }, DEPTH_REPORT_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [phase, onProgress, state]);

  // 사이드바 entries — 자기 자신 + (dev 모드면) mock 4명
  const [myDepth, setMyDepth] = useState(0);
  useEffect(() => {
    if (phase !== "PLAYING") return;
    const id = window.setInterval(() => setMyDepth(state.depth), 200);
    return () => window.clearInterval(id);
  }, [phase, state]);

  const sidebarEntries = useSidebarEntries(myNickname, myDepth, liveRanking);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: "radial-gradient(circle at 50% 30%, #1a0e08 0%, #050201 100%)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
        padding: 16,
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      {/* 게임 윈도우 — 풀스크린 아님 */}
      <div
        style={{
          position: "relative",
          width: "min(540px, calc(100% - 232px))",
          height: "min(720px, 100%)",
          aspectRatio: "3 / 4",
          maxHeight: "100%",
          background: "#0a0506",
          border: "2px solid #c89060",
          borderRadius: 6,
          boxShadow: "0 0 0 1px rgba(200,144,96,0.22), 0 16px 48px rgba(0,0,0,0.7)",
          overflow: "hidden",
        }}
      >
        <canvas
          ref={canvasRef}
          style={{ width: "100%", height: "100%", display: "block" }}
        />
        {phase === "PLAYING" && <TimerOverlay />}
        {phase === "WAITING" && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#ffd166",
              fontFamily: "Pretendard, sans-serif",
              fontSize: 18,
            }}
          >
            시작 대기 중…
          </div>
        )}
      </div>

      {/* 사이드바 — 오른쪽 플레이어 깊이 */}
      <div style={{ height: "min(720px, 100%)", flexShrink: 0 }}>
        <RankingSidebar entries={sidebarEntries} myNickname={myNickname} />
      </div>
    </div>
  );
}

/**
 * 자기 + (옵션) liveRanking + (개발모드) mock dummy 다음 플레이어를 합성해 entries 반환.
 * mock은 시간 따라 약간 움직여서 살아있는 듯한 인상.
 */
function useSidebarEntries(
  myNickname: string,
  myDepth: number,
  external?: RankingEntry[],
): RankingEntry[] {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!import.meta.env.DEV || external) return;
    const id = setInterval(() => setTick((t) => t + 1), 800);
    return () => clearInterval(id);
  }, [external]);

  if (external && external.length > 0) {
    const hasMe = external.some((e) => e.nickname === myNickname);
    return hasMe ? external : [...external, { nickname: myNickname, depth: myDepth }];
  }

  if (!import.meta.env.DEV) {
    return [{ nickname: myNickname, depth: myDepth }];
  }

  // dev mock: 4명 가짜 플레이어. tick 기반으로 의사-랜덤 깊이 progression.
  const mocks: RankingEntry[] = MOCK_BOT_NAMES.map((name, i) => ({
    nickname: name,
    depth: Math.max(0, Math.floor(tick * (1.6 + i * 0.4) - i * 8)),
  }));
  return [{ nickname: myNickname, depth: myDepth }, ...mocks];
}

const MOCK_BOT_NAMES = ["오리너구리", "두더지장군", "광부김씨", "지구탐사선"];

function TimerOverlay(): ReactElement {
  const [secondsLeft, setSecondsLeft] = useState(GAME_DURATION_SEC);

  useEffect(() => {
    const startedAt = Date.now();
    const id = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setSecondsLeft(Math.max(0, GAME_DURATION_SEC - elapsed));
    }, 200);
    return () => clearInterval(id);
  }, []);

  const warn = secondsLeft <= 10;
  return (
    <div
      style={{
        position: "absolute",
        top: 8,
        right: 12,
        padding: "4px 12px",
        background: "rgba(0, 0, 0, 0.55)",
        borderRadius: 4,
        color: warn ? "#ff6b6b" : "#ffe7a8",
        fontFamily: "Pretendard, sans-serif",
        fontSize: 20,
        fontWeight: 800,
        letterSpacing: 1,
        textShadow: warn ? "0 0 8px rgba(255,107,107,0.6)" : "none",
        zIndex: 10,
      }}
    >
      {secondsLeft}초
    </div>
  );
}

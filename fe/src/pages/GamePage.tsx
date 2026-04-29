import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import SpaceBackground from "../components/SpaceBackground";
import SlotReveal from "../components/SlotReveal";
import PortalTransition from "../components/PortalTransition";
import { useWipeNavigate } from "../components/PageTransition";
import { useUserStore } from "../store/userStore";
import { useRoomStore } from "../store/roomStore";
import { useSocketStore } from "../store/socketStore";
import {
  registerRoomListener,
  unregisterRoomListener,
} from "../lib/roomEvents";
import type {
  GameModuleProps,
  RankPayload,
  EndRoomPayload,
  Player,
  RankEntry,
  Timer,
  SocketEvent,
} from "../types/game";

// ─── Game module registry (자동 매핑 + lazy) ──────────────────────────────────
// fe/src/games/<GAME_TYPE>/ShellAdapter.tsx 패턴을 자동 수집 → React.lazy로 감싸 코드 분할.
// 폴더명이 곧 백엔드 gameType (UPPER_SNAKE_CASE).
const modules = import.meta.glob<{ default: React.FC<GameModuleProps> }>(
  "../games/*/ShellAdapter.tsx",
);
const GAME_REGISTRY: Record<
  string,
  React.FC<GameModuleProps>
> = Object.fromEntries(
  Object.entries(modules).flatMap(([path, importer]) => {
    const gameType = path.match(/\/games\/([^/]+)\//)?.[1];
    return gameType ? [[gameType, lazy(importer)] as const] : [];
  }),
);

// ─── Game logo registry ──────────────────────────────────────────────────────
// fe/src/assets/games/<GameType>.png 자동 수집 — GameHistoryBar의 portal 아이콘에서 사용.
const logoModules = import.meta.glob("../assets/games/*.png", {
  eager: true,
  import: "default",
}) as Record<string, string>;
const GAME_LOGOS: Record<string, string> = Object.fromEntries(
  Object.entries(logoModules).flatMap(([path, url]) => {
    const m = path.match(/\/games\/([^.]+)\.png$/);
    return m ? [[m[1], url] as [string, string]] : [];
  }),
);

function PlaceholderGame({ timer, onEnd }: GameModuleProps) {
  const elapsed = Date.now() - new Date(timer.serverStartedAt).getTime();
  const remaining = Math.max(0, timer.durationSeconds * 1000 - elapsed);
  const [msLeft, setMsLeft] = useState(remaining);

  useEffect(() => {
    const id = setInterval(() => {
      setMsLeft((prev) => {
        if (prev <= 100) {
          clearInterval(id);
          onEnd(Math.floor(Math.random() * 100));
          return 0;
        }
        return prev - 100;
      });
    }, 100);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="flex flex-col items-center justify-center gap-6">
      <p className="text-white/40 text-sm">게임 모듈 준비 중</p>
      <p className="text-6xl font-bold tabular-nums">
        {(msLeft / 1000).toFixed(1)}
      </p>
    </div>
  );
}
// ─────────────────────────────────────────────────────────────────────────────

type Phase =
  | { kind: "loading" }
  | {
      kind: "selecting";
      GameComponent: React.FC<GameModuleProps>;
      gameType: string;
      gameTitle?: string;
      timer: Timer;
      config: unknown;
    }
  | {
      kind: "warping";
      GameComponent: React.FC<GameModuleProps>;
      gameType: string;
      timer: Timer;
      config: unknown;
    }
  | {
      kind: "playing";
      GameComponent: React.FC<GameModuleProps>;
      gameType: string;
      timer: Timer;
      config: unknown;
      players: Player[];
    }
  | { kind: "minigame-result"; gameType: string; result: RankPayload }
  | { kind: "between-games"; leaderboard: RankPayload };

const PORTAL_DURATION_MS = 3000;
const MINIGAME_RESULT_DURATION_MS = 5000; // 게임 내부 랭킹 노출 시간 (다음 GAME_INTERMEDIATE_RANK 도착 전 채움)

export default function GamePage() {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const wipeNavigate = useWipeNavigate();
  const nickname = useUserStore((s) => s.nickname);
  const client = useSocketStore((s) => s.client);
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [liveRanking, setLiveRanking] = useState<RankEntry[]>([]);
  // 진행된 + 현재 게임 enum 목록 (마지막 원소가 현재 게임). 슬롯 회전 중에는 갱신하지 않고
  // 게임 mount(playing 진입) 시점에 적용 — 슬롯 결과 spoiler 방지.
  const [gameHistories, setGameHistorys] = useState<string[]>([]);
  const pendingHistoriesRef = useRef<string[]>([]);
  // 방 생성 시 정해진 총 게임 수. 진행 바에 placeholder(?) 칸 수를 결정.
  const gameCount = useRoomStore((s) => s.gameCount);
  const playersRef = useRef<Player[]>([]);

  // store에 보관된 GAME_LOAD를 phase 'selecting'(슬롯 reveal)으로 띄움.
  // SlotReveal onComplete → 'warping' → Portal onComplete → 'playing'.
  // 결과 화면(between-games) 중이면 phase를 유지해 setTimeout 종료 후 force=true로 다시 호출됨.
  const advanceToNextGame = useCallback((force = false) => {
    const next = useRoomStore.getState().currentGameLoad;
    if (!next) return;
    setPhase((prev) => {
      // 결과 phase(게임 내부 랭킹 / 누적) 중이면 setTimeout 종료까지 대기.
      if (
        !force &&
        (prev.kind === "minigame-result" || prev.kind === "between-games")
      ) {
        return prev;
      }
      const GameComponent = GAME_REGISTRY[next.gameType] ?? PlaceholderGame;
      // 헤더 갱신은 슬롯/포탈이 끝나고 enterPlaying에서 적용 (슬롯 결과 spoiler 방지)
      pendingHistoriesRef.current = next.gameHistories ?? [];
      useRoomStore.getState().setCurrentGameLoad(null);
      return {
        kind: "selecting",
        GameComponent,
        gameType: next.gameType,
        gameTitle: next.title,
        timer: next.timer,
        config: next.config,
      };
    });
  }, []);

  // selecting → warping (SlotReveal onComplete) → playing (Portal onComplete)
  // 슬롯 착지 후 포탈 진입 → 게임 mount까지 시각적으로 끊김 없음.
  const enterWarping = useCallback(() => {
    setPhase((prev) => {
      if (prev.kind !== "selecting") return prev;
      return {
        kind: "warping",
        GameComponent: prev.GameComponent,
        gameType: prev.gameType,
        timer: prev.timer,
        config: prev.config,
      };
    });
  }, []);

  const enterPlaying = useCallback(() => {
    setPhase((prev) => {
      if (prev.kind !== "warping") return prev;
      // 슬롯/포탈 종료 → 게임 mount 시점에 헤더 진행도 갱신
      setGameHistorys(pendingHistoriesRef.current);
      return {
        kind: "playing",
        GameComponent: prev.GameComponent,
        gameType: prev.gameType,
        timer: prev.timer,
        config: prev.config,
        players: playersRef.current,
      };
    });
  }, []);

  // store의 currentGameLoad가 채워질 때마다 진입 시도 (마운트 시 + GAME_LOAD 도착 시 모두 커버).
  // useSocketLifecycle 전역 구독이 store에 보관해도 GamePage가 자동 반응.
  const currentGameLoad = useRoomStore((s) => s.currentGameLoad);
  // currentGameLoad는 advanceToNextGame에서 즉시 null로 비워지므로 마지막 게임 판정용으로 ref에 보존.
  const lastGameOrderRef = useRef<{ order: number; total: number } | null>(null);
  useEffect(() => {
    if (currentGameLoad) {
      lastGameOrderRef.current = {
        order: currentGameLoad.currentGameOrder,
        total: currentGameLoad.totalGameCount,
      };
      advanceToNextGame();
    }
  }, [currentGameLoad, advanceToNextGame]);

  // minigame-result phase 진입 시 5초 후 loading으로 — GAME_INTERMEDIATE_RANK / GAME_END 대기.
  useEffect(() => {
    if (phase.kind !== "minigame-result") return;
    const t = window.setTimeout(() => {
      setPhase((prev) =>
        prev.kind === "minigame-result" ? { kind: "loading" } : prev,
      );
    }, MINIGAME_RESULT_DURATION_MS);
    return () => clearTimeout(t);
  }, [phase.kind]);

  // 방 브로드캐스트 이벤트 listener 등록.
  // GAME_LOAD는 useSocketLifecycle이 store에 저장 → useEffect[currentGameLoad]에서 advanceToNextGame이 처리하므로 여기선 다루지 않음.
  const handlerRef = useRef<(event: SocketEvent) => void>(() => {});
  handlerRef.current = (event) => {
    if (event.eventType === "GAME_INTERMEDIATE_RANK") {
      const ranks = event.payload as RankEntry[];
      setLiveRanking(ranks);
      // 마지막 게임이면 곧 GAME_END으로 ResultPage 직행 → 누적 집계 화면 생략
      const order = lastGameOrderRef.current;
      const isLastGame = order !== null && order.order === order.total;
      if (isLastGame) return;

      const me = ranks.find((r) => r.nickname === (nickname ?? ""));
      const leaderboard: RankPayload = {
        rank: me?.rank ?? 0,
        score: me?.score ?? 0,
        participants: ranks,
      };
      setPhase({ kind: "between-games", leaderboard });
      setTimeout(() => advanceToNextGame(true), 5000);
    }

    if (event.eventType === "GAME_END") {
      const ranks = event.payload as RankEntry[];
      const me = ranks.find((r) => r.nickname === (nickname ?? ""));
      const payload: EndRoomPayload = {
        title: useRoomStore.getState().title ?? "",
        rank: me?.rank ?? 0,
        score: me?.score ?? 0,
        participants: ranks,
      };
      setLiveRanking(ranks);
      // GAME_END는 마지막 게임에만 발생 → 누적 집계 화면 없이 곧장 최종 결과 페이지로
      wipeNavigate(`/rooms/${roomId}/result`, { state: payload });
    }
  };
  useEffect(() => {
    const dispatch = (event: SocketEvent) => handlerRef.current(event);
    registerRoomListener(dispatch);
    return () => unregisterRoomListener(dispatch);
  }, []);

  const handleGameEnd = (score: number, finalRanking?: RankEntry[]) => {
    const client = useSocketStore.getState().client;
    if (!client?.connected || !roomId) return;
    client.publish({
      destination: `/app/room/${roomId}`,
      body: JSON.stringify({ eventType: "END_MINIGAME", payload: { score } }),
    });

    // finalRanking을 보낸 게임은 "게임 내부 랭킹" 단계 5초 노출 후 누적 랭킹/다음 게임 대기.
    // 안 보낸 게임은 곧장 loading으로 가서 GAME_INTERMEDIATE_RANK 또는 GAME_END가 도착할 때까지 기다림.
    setPhase((prev) => {
      if (prev.kind !== "playing") return prev;
      if (finalRanking && finalRanking.length > 0) {
        const me = finalRanking.find((r) => r.nickname === (nickname ?? ""));
        const result: RankPayload = {
          rank: me?.rank ?? 0,
          score: me?.score ?? 0,
          participants: finalRanking,
        };
        return { kind: "minigame-result", gameType: prev.gameType, result };
      }
      return { kind: "loading" };
    });
  };

  return (
    <div className="relative flex flex-col min-h-screen text-white">
      <SpaceBackground />

      {/* 상단 게임 진행 바: normal flow로 두어 main이 헤더 바로 아래에 자연스럽게 이어지게 한다. */}
      <GameHistoryBar histories={gameHistories} total={gameCount} />

      <main className="relative z-10 flex-1 flex items-center justify-center px-6 pt-2 pb-6 min-h-0">
        <AnimatePresence mode="wait">
          {/* ── 게임 로딩 중 ── */}
          {phase.kind === "loading" && (
            <motion.div
              key="loading"
              className="absolute inset-0 pointer-events-none"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <DimensionLoader
                eyebrow="GO GO GO"
                label="다음 차원으로 이동 중"
              />
            </motion.div>
          )}

          {/* ── 슬롯 reveal — GAME_LOAD 직후 ~2.5s ── */}
          {phase.kind === "selecting" && (
            <motion.div
              key="selecting"
              className="flex flex-col items-center justify-center"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <SlotReveal
                gameType={phase.gameType}
                gameTitle={phase.gameTitle}
                durationMs={2500}
                onComplete={enterWarping}
              />
            </motion.div>
          )}

          {/* ── 차원이동 (포탈 진입) — 1.2s ── */}
          {phase.kind === "warping" && (
            <motion.div
              key="warping"
              className="absolute inset-0"
              initial={{ opacity: 1 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <PortalTransition
                durationMs={PORTAL_DURATION_MS}
                onComplete={enterPlaying}
              />
            </motion.div>
          )}

          {/* ── 게임 플레이 (16:9) ── */}
          {/*
            게임 모듈 디자인 기준 해상도: 1280 × 720 (16:9).
            모든 게임은 이 박스 안에서 width:100%/height:100%로 채우도록 작성한다.
            viewport 단위(100vw/100vh)나 position: fixed는 사용 금지.
          */}
          {phase.kind === "playing" && (
            <motion.div
              key="playing"
              className="relative aspect-video overflow-hidden"
              // 디자인 기준 해상도 1280×720. 큰 화면에서는 박스를 1280까지 키우고,
              // 작은 viewport에서는 width를 (1) 가로 viewport - padding, (2) 1280px(max),
              // (3) 세로 viewport - 헤더/여유 기반 16/9 환산값 중 가장 작은 값으로 제한한다.
              // height는 aspect-video로 자동 계산. 200px = main pt-44(176) + pb-6(24).
              style={{
                width:
                  "min(calc(100vw - 48px), 1280px, calc((100vh - 200px) * 16 / 9))",
              }}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
            >
              {/*
                게임 모듈 안의 position: fixed 요소(BUBBLE_BOOM의 .canvas-shell, HUD, NPC 등)를
                이 박스 안에 가두기 위한 wrapper.
                - transform/contain 둘 중 하나라도 걸리면 자식 fixed의 containing block이 viewport 대신 이 div가 됨.
                - 두 가지를 함께 적용해 브라우저 호환성을 폭넓게 확보.
              */}
              <div
                className="absolute inset-0"
                style={{ transform: "translateZ(0)", contain: "paint" }}
              >
                <Suspense
                  fallback={
                    <DimensionLoader
                      eyebrow="DIMENSION LOAD"
                      label="게임 모듈 다운로드 중"
                    />
                  }
                >
                  <phase.GameComponent
                    config={phase.config}
                    timer={phase.timer}
                    players={phase.players}
                    myNickname={nickname ?? ""}
                    liveRanking={liveRanking}
                    socket={client!}
                    onEnd={handleGameEnd}
                  />
                </Suspense>
              </div>
            </motion.div>
          )}

          {/* ── 게임 내부 랭킹 (per-game) ── */}
          {/* 게임이 onEnd에 finalRanking을 보낸 경우에만 노출. 5초 후 자동으로
              loading으로 돌아가 GAME_INTERMEDIATE_RANK 또는 GAME_END 대기 → between-games. */}
          {phase.kind === "minigame-result" && (
            <motion.div
              key="minigame-result"
              className="flex flex-col items-center justify-center gap-8 px-8"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -30 }}
            >
              <p className="text-white/50 tracking-widest text-sm uppercase">
                이번 게임 결과
              </p>
              <div className="flex flex-col items-center gap-2">
                <p className="text-5xl font-bold text-yellow-300">
                  {phase.result.rank}위
                </p>
                <p className="text-xl text-white/70">
                  {phase.result.score.toLocaleString()}점
                </p>
              </div>
              <RankTable
                entries={phase.result.participants}
                myNickname={nickname ?? ""}
              />
              <p className="text-white/30 text-sm">5초 후 누적 순위...</p>
            </motion.div>
          )}

          {/* ── 중간 리더보드 — 차원 누적 랭킹 ── */}
          {phase.kind === "between-games" && (
            <motion.div
              key="between-games"
              className="relative w-full max-w-2xl rounded-[28px] bg-white/3 border border-white/10 backdrop-blur-2xl p-12 flex flex-col gap-8 shadow-[0_8px_60px_rgba(168,85,247,0.12)] overflow-hidden"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -30 }}
            >
              {/* 위쪽 미세한 빛줄 (헤드라이트) */}
              <span className="pointer-events-none absolute inset-x-12 top-0 h-px bg-linear-to-r from-transparent via-purple-300/40 to-transparent" />

              {/* 상단 라벨 */}
              <div className="flex items-center gap-2.5">
                <motion.span
                  className="w-1.5 h-1.5 rounded-full bg-cyan-300 shrink-0"
                  animate={{ opacity: [1, 0.3, 1] }}
                  transition={{ duration: 1.6, repeat: Infinity }}
                />
                <p className="text-purple-200/70 text-[0.7rem] tracking-[0.4em] font-medium uppercase">
                  중간 정산 중
                </p>
              </div>

              {/* 내 순위 강조 */}
              <div className="flex flex-col items-center gap-1">
                <span className="text-purple-200/50 text-[0.7rem] tracking-[0.35em] uppercase">
                  누적 순위
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-7xl font-extralight text-white tabular-nums [text-shadow:0_2px_24px_rgba(168,85,247,0.45)]">
                    {phase.leaderboard.rank}
                  </span>
                  <span className="text-7xl font-extralight text-purple-200/70">
                    위
                  </span>
                </div>
                <span className="mt-1 text-base text-purple-200/80 tabular-nums tracking-wider">
                  {phase.leaderboard.score.toLocaleString()}
                  <span className="ml-1 text-purple-300/50">점</span>
                </span>
              </div>

              {/* 구분선 */}
              <div className="h-px bg-linear-to-r from-transparent via-white/15 to-transparent" />

              <RankTable
                entries={phase.leaderboard.participants}
                myNickname={nickname ?? ""}
              />

              <p className="text-purple-300/40 text-[0.8rem] tracking-[0.35em] uppercase text-center">
                5초 후 다음 차원으로 이동...
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* DEV 패널 */}
      {import.meta.env.DEV && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 bg-black/80 border border-white/20 rounded-xl p-4 text-xs">
          <p className="text-white/40 font-bold mb-1">DEV</p>
          <button
            onClick={() => {
              const mockTimer: Timer = {
                durationSeconds: 30,
                serverNow: new Date().toISOString(),
                serverStartedAt: new Date().toISOString(),
              };
              const targetGameType = "PLUM_BLOSSOM_SLASH";
              const GameComponent =
                GAME_REGISTRY[targetGameType] ?? PlaceholderGame;
              // 진행 바 UI 확인용 mock: 총 10게임 중 5번째 라운드
              const store = useRoomStore.getState();
              store.setRoom(store.roomId ?? "dev", store.title ?? "DEV", 10);
              setGameHistorys([
                "BUBBLE_BOOM",
                "MZ_TYPING",
                "DASH_DASH",
                "CARROT_RAID",
                targetGameType,
              ]);
              setPhase({
                kind: "playing",
                GameComponent,
                gameType: targetGameType,
                timer: mockTimer,
                config: "",
                players: [],
              });
            }}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 transition"
          >
            GAME_LOAD 시뮬 (PLUM_BLOSSOM_SLASH)
          </button>
          <button
            onClick={() => {
              const mockRank: RankPayload = {
                rank: 1,
                score: 1200,
                participants: [
                  { nickname: nickname ?? "나", rank: 1, score: 1200 },
                  { nickname: "우주인#9999", rank: 2, score: 980 },
                  { nickname: "플레이어#1234", rank: 3, score: 750 },
                ],
              };
              setPhase({ kind: "between-games", leaderboard: mockRank });
              setTimeout(() => setPhase({ kind: "loading" }), 5000);
            }}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 transition"
          >
            GAME_INTERMEDIATE_RANK 시뮬
          </button>
          <button
            onClick={() =>
              navigate(`/rooms/${roomId}/result`, {
                state: {
                  title: "테스트 방",
                  rank: 1,
                  score: 2500,
                  participants: [
                    { nickname: nickname ?? "나", rank: 1, score: 2500 },
                    { nickname: "우주인#9999", rank: 2, score: 1980 },
                    { nickname: "플레이어#1234", rank: 3, score: 1450 },
                  ],
                },
              })
            }
            className="px-3 py-1.5 rounded-lg bg-purple-600/60 hover:bg-purple-500/60 text-white transition"
          >
            GAME_END 시뮬
          </button>
        </div>
      )}
    </div>
  );
}

function GameHistoryBar({
  histories,
  total,
}: {
  histories: string[];
  total: number;
}) {
  const currentIdx = histories.length - 1;
  const safeTotal = Math.max(total, histories.length, 1);

  return (
    <header className="relative z-10 flex items-center justify-center gap-4 px-8 py-7 border-b border-white/10 bg-black/30 backdrop-blur-sm">
      <div className="hidden md:flex flex-col items-end gap-0.5 mr-2">
        <span className="text-white/40 text-[10px] tracking-[0.2em]">
          진행도
        </span>
        <span className="text-white font-bold tabular-nums">
          {histories.length}
          <span className="text-white/30"> / {safeTotal}</span>
        </span>
      </div>
      {Array.from({ length: safeTotal }, (_, idx) => {
        const isFuture = idx >= histories.length;
        const isCurrent = idx === currentIdx;
        const isDone = idx < currentIdx;
        const gameType = isFuture ? null : histories[idx];
        const logo = gameType ? GAME_LOGOS[gameType] : null;
        return (
          <div key={idx} className="flex items-center gap-3">
            {idx > 0 && (
              <div className="flex items-center gap-1">
                <span
                  className={`w-1 h-1 rounded-full ${isDone || isCurrent ? "bg-purple-400" : "bg-white/20"}`}
                />
                <span
                  className={`w-1 h-1 rounded-full ${isDone || isCurrent ? "bg-purple-400" : "bg-white/20"}`}
                />
                <span
                  className={`w-1 h-1 rounded-full ${isDone || isCurrent ? "bg-purple-400" : "bg-white/20"}`}
                />
              </div>
            )}
            {/* 차원이동 portal — 흐릿한 halo + 회전 conic ring + 호흡하는 본체 */}
            <div className="relative w-16 h-16" title={gameType ?? "미진행"}>
              {isCurrent && (
                <>
                  {/* 외곽 halo: 흐릿하게 퍼지는 아우라, 천천히 부풀었다 줄어듦 */}
                  <motion.div
                    className="absolute -inset-3 rounded-2xl pointer-events-none"
                    style={{
                      background:
                        "radial-gradient(circle, rgba(168,85,247,0.6) 0%, rgba(6,182,212,0.35) 50%, transparent 78%)",
                      filter: "blur(14px)",
                    }}
                    animate={{ scale: [1, 1.2, 1], opacity: [0.5, 0.95, 0.5] }}
                    transition={{
                      duration: 3,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                  />
                  {/* 메인 회전 conic ring (시계방향) */}
                  <motion.div
                    className="absolute -inset-0.5 rounded-2xl pointer-events-none"
                    style={{
                      background:
                        "conic-gradient(from 0deg, transparent 0deg, rgba(168,85,247,0.9) 80deg, rgba(6,182,212,0.95) 160deg, transparent 240deg, rgba(236,72,153,0.75) 320deg, transparent 360deg)",
                      filter: "blur(5px)",
                    }}
                    animate={{ rotate: 360 }}
                    transition={{
                      duration: 5,
                      repeat: Infinity,
                      ease: "linear",
                    }}
                  />
                  {/* 보조 역회전 ring (느리게) */}
                  <motion.div
                    className="absolute inset-0 rounded-2xl pointer-events-none"
                    style={{
                      background:
                        "conic-gradient(from 180deg, transparent 0deg, rgba(99,102,241,0.55) 120deg, transparent 240deg, rgba(236,72,153,0.5) 320deg, transparent 360deg)",
                      filter: "blur(8px)",
                    }}
                    animate={{ rotate: -360 }}
                    transition={{
                      duration: 9,
                      repeat: Infinity,
                      ease: "linear",
                    }}
                  />
                </>
              )}

              {/* portal 본체 */}
              <motion.div
                className={[
                  "relative w-full h-full rounded-2xl overflow-hidden border-2 flex items-center justify-center",
                  isCurrent
                    ? "border-purple-200/80 shadow-[0_0_30px_rgba(168,85,247,0.55)]"
                    : isDone
                      ? "border-purple-400/35 opacity-75"
                      : isFuture
                        ? "border-dashed border-white/20 opacity-55"
                        : "border-white/10 opacity-40",
                ].join(" ")}
                style={{
                  background: isCurrent
                    ? "radial-gradient(circle at center, rgba(124,58,237,0.6) 0%, rgba(8,4,28,0.92) 78%)"
                    : isDone
                      ? "radial-gradient(circle at center, rgba(67,28,134,0.32) 0%, rgba(0,0,0,0.85) 80%)"
                      : isFuture
                        ? "radial-gradient(circle at center, rgba(15,23,42,0.55) 0%, rgba(0,0,0,0.88) 80%)"
                        : "radial-gradient(circle at center, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.85) 80%)",
                  boxShadow: "inset 0 0 16px rgba(0,0,0,0.7)",
                }}
                animate={isCurrent ? { scale: [1, 1.04, 1] } : undefined}
                transition={{
                  duration: 3.5,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              >
                {/* 안쪽 신비한 빛 — 로고 뒤에서 천천히 깜빡 (current만) */}
                {isCurrent && (
                  <motion.div
                    className="absolute inset-0 rounded-2xl pointer-events-none"
                    style={{
                      background:
                        "radial-gradient(circle at 50% 50%, rgba(168,85,247,0.45) 0%, transparent 60%)",
                    }}
                    animate={{ opacity: [0.35, 0.85, 0.35] }}
                    transition={{
                      duration: 2.4,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                  />
                )}
                {logo ? (
                  <img
                    src={logo}
                    alt={gameType!}
                    className="relative w-full h-full object-contain p-2"
                  />
                ) : isFuture ? (
                  <span className="relative text-white/40 text-2xl font-bold">
                    ?
                  </span>
                ) : (
                  <span className="relative text-[10px] text-white/50 px-1 text-center leading-tight">
                    {gameType}
                  </span>
                )}
              </motion.div>

              {/* 뱃지 / 라벨 — wrapper 기준 absolute */}
              {isDone && (
                <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 border-2 border-black/60 flex items-center justify-center text-[10px] font-bold text-black z-10">
                  ✓
                </span>
              )}
              {isCurrent && (
                <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-purple-500 text-[9px] font-bold tracking-widest text-white whitespace-nowrap z-10">
                  현재
                </span>
              )}
              <span
                className={[
                  "absolute -bottom-5 left-1/2 -translate-x-1/2 text-[10px] tracking-widest tabular-nums whitespace-nowrap",
                  isCurrent
                    ? "text-purple-300 font-bold"
                    : isFuture
                      ? "text-white/30"
                      : "text-white/40",
                ].join(" ")}
              >
                ROUND {idx + 1}
              </span>
            </div>
          </div>
        );
      })}
    </header>
  );
}

function DimensionLoader({
  eyebrow,
  label,
}: {
  eyebrow: string;
  label: string;
}) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-8 pointer-events-none">
      {/* 3중 회전 링 */}
      <div className="relative w-28 h-28">
        {/* 외곽 링 — 보라, 시계방향 */}
        <motion.div
          className="absolute inset-0 rounded-full border-2 border-transparent"
          style={{
            borderTopColor: "rgba(168,85,247,0.85)",
            borderRightColor: "rgba(168,85,247,0.4)",
            filter: "drop-shadow(0 0 12px rgba(168,85,247,0.6))",
          }}
          animate={{ rotate: 360 }}
          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
        />
        {/* 내부 링 — 시안, 반시계 */}
        <motion.div
          className="absolute inset-3 rounded-full border-2 border-transparent"
          style={{
            borderTopColor: "rgba(103,232,249,0.85)",
            borderLeftColor: "rgba(103,232,249,0.4)",
            filter: "drop-shadow(0 0 10px rgba(103,232,249,0.55))",
          }}
          animate={{ rotate: -360 }}
          transition={{ duration: 1.4, repeat: Infinity, ease: "linear" }}
        />
        {/* 중심 코어 — 호흡 */}
        <motion.div
          className="absolute inset-10 rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(216,180,254,0.9) 0%, rgba(168,85,247,0.45) 55%, transparent 80%)",
            filter: "blur(2px)",
          }}
          animate={{ scale: [1, 1.25, 1], opacity: [0.7, 1, 0.7] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
        />
      </div>

      {/* 텍스트 */}
      <div className="flex flex-col items-center gap-2">
        <p className="text-cyan-200/80 text-[0.7rem] tracking-[0.4em] font-medium uppercase">
          ▸ {eyebrow}
        </p>
        <p className="text-2xl font-extralight text-white tracking-wider [text-shadow:0_0_18px_rgba(168,85,247,0.45)]">
          {label}
          <motion.span
            className="inline-block ml-1"
            animate={{ opacity: [0.2, 1, 0.2] }}
            transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
          >
            ...
          </motion.span>
        </p>
      </div>
    </div>
  );
}

function RankTable({
  entries,
  myNickname,
}: {
  entries: RankEntry[];
  myNickname: string;
}) {
  return (
    <div className="w-full flex flex-col gap-1.5">
      {entries.map((e) => {
        const isMe = e.nickname === myNickname;
        const isTop3 = e.rank <= 3;
        return (
          <div
            key={e.nickname}
            className={[
              "grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border px-4 py-2.5 transition",
              isMe
                ? "border-white/30 bg-white/8 shadow-[0_0_20px_rgba(216,180,254,0.18)]"
                : isTop3
                  ? "border-white/15 bg-white/3"
                  : "border-white/8 bg-transparent",
            ].join(" ")}
          >
            <span
              className={[
                "text-center text-base font-bold tabular-nums",
                isTop3 ? "text-purple-100" : "text-purple-200/50",
              ].join(" ")}
            >
              {e.rank === 1
                ? "🥇"
                : e.rank === 2
                  ? "🥈"
                  : e.rank === 3
                    ? "🥉"
                    : `#${e.rank}`}
            </span>
            <span
              className={[
                "min-w-0 truncate text-base tracking-wide",
                isMe ? "text-white font-semibold" : "text-purple-100/80",
              ].join(" ")}
              title={e.nickname}
            >
              {e.nickname}
            </span>
            <span
              className={[
                "text-base tabular-nums",
                isMe ? "text-white font-semibold" : "text-purple-200/70",
              ].join(" ")}
            >
              {e.score.toLocaleString()}
            </span>
          </div>
        );
      })}
    </div>
  );
}

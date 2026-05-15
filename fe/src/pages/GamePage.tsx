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
import DimensionLoader from "../components/DimensionLoader";
import WaitingForOthers from "../components/WaitingForOthers";
import { GAME_META } from "../components/gameMeta";
import { useWipeNavigate } from "../components/PageTransition";
import { useUserStore } from "../store/userStore";
import { useRoomStore } from "../store/roomStore";
import { useSocketStore } from "../store/socketStore";
import {
  registerRoomListener,
  unregisterRoomListener,
} from "../lib/roomEvents";
import { preloadCommonAssets, preloadGameAssets } from "../lib/gameAssetPreload";
import type {
  GameModuleProps,
  RankPayload,
  EndRoomPayload,
  Player,
  RankEntry,
  Timer,
  SocketEvent,
} from "../types/game";

// ─── Game module registry (자동 매핑 + lazy + preload) ────────────────────────
// fe/src/games/<GAME_TYPE>/ShellAdapter.tsx 패턴을 자동 수집 → React.lazy로 감싸 코드 분할.
// 폴더명이 곧 백엔드 gameType (UPPER_SNAKE_CASE).
//
// MODULE_IMPORTERS: gameType → 원본 importer 함수. GAME_LOAD 도착 즉시 호출하면
// chunk가 백그라운드 다운로드 시작 → 슬롯+포탈(9.4s) 동안 적재 완료 → 게임 모듈 mount 시
// Suspense fallback 거의 안 뜸. 같은 importer는 번들러가 캐싱하므로 여러 번 호출해도 안전.
const modules = import.meta.glob<{ default: React.FC<GameModuleProps> }>(
  "../games/*/ShellAdapter.tsx",
);
const MODULE_IMPORTERS: Record<string, () => Promise<unknown>> =
  Object.fromEntries(
    Object.entries(modules).flatMap(([path, importer]) => {
      const gameType = path.match(/\/games\/([^/]+)\//)?.[1];
      return gameType ? [[gameType, importer] as const] : [];
    }),
  );
const GAME_REGISTRY: Record<
  string,
  React.FC<GameModuleProps>
> = Object.fromEntries(
  Object.entries(MODULE_IMPORTERS).map(([gameType, importer]) => [
    gameType,
    lazy(importer as () => Promise<{ default: React.FC<GameModuleProps> }>),
  ]),
);

function preloadGameModule(gameType: string): void {
  MODULE_IMPORTERS[gameType]?.();
}

function getGameLogo(gameType: string): string {
  // ELEMENT_CLASH는 common/slot_asset이 아닌 element/ 폴더에 PNG로 업로드됨.
  if (gameType === "ELEMENT_CLASH") {
    return "https://d2org2i71ujebd.cloudfront.net/element/slot-logo.png";
  }
  // DRAWING은 lower_snake가 아닌 camelCase 파일명(drawAI)으로 업로드됨.
  if (gameType === "DRAWING") {
    return "https://d2org2i71ujebd.cloudfront.net/common/slot_asset/drawAI.png";
  }
  // 슬롯 머신이 쓰는 .webp와 동일 자산 재사용 — 슬롯이 보이면 헤더도 즉시 보임 (캐시 적중).
  // 이전 .png는 일부 게임만 업로드돼있어 새 게임에서 헤더 로고가 누락되는 케이스 발생.
  return `https://d2org2i71ujebd.cloudfront.net/common/slot_asset/${gameType.toLowerCase()}.webp`;
}

// 점수 기준 내림차순 정렬 후 1224 (competition) 랭킹 부여 — 동점은 같은 등수, 다음 등수는 인원수만큼 건너뜀.
// BE가 보내는 rank가 sequential(1,2,3,4,5)인 경우에도 FE에서 동점 보정.
function computeRanks1224(entries: RankEntry[]): RankEntry[] {
  const sorted = [...entries].sort((a, b) => b.score - a.score);
  let currentRank = 0;
  let prevScore = Number.POSITIVE_INFINITY;
  return sorted.map((e, i) => {
    if (e.score < prevScore) {
      currentRank = i + 1;
      prevScore = e.score;
    }
    return { ...e, rank: currentRank };
  });
}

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
  | {
      kind: "between-games";
      leaderboard: RankPayload;
      // 직전 between-games의 내 누적 rank — 이번 라운드와 다르면 내 row를 옛 위치에서 새 위치로 슬라이드 애니메이션.
      // null = 첫 라운드(애니메이션 없음).
      myRankAnimFrom: number | null;
    };

// 포탈은 단순 연출 — 짧게. 그만큼 슬롯 hold가 길어져 게임 정보 인지 시간 확보 (총 wait 시간 동일).
const PORTAL_DURATION_MS = 1500;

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

  // 딥링크/새로고침으로 직접 진입한 경우 RoomListPage를 안 거쳐 store.roomId가 비어 있다.
  // useSocketLifecycle은 store.roomId가 채워져 있어야 활성화되므로 URL roomId를 placeholder로 주입.
  // title/gameCount/participants는 ROOM_SYNC 응답으로, 진행 중 게임은 ROOM_RESYNC 응답으로 곧 채워짐.
  useEffect(() => {
    if (!roomId) return;
    if (useRoomStore.getState().roomId !== roomId) {
      useRoomStore.getState().setRoom(roomId, "", 0);
    }
  }, [roomId]);

  // store에 보관된 GAME_LOAD를 phase 'selecting'(슬롯 reveal)으로 띄움.
  // SlotReveal onComplete → 'warping' → Portal onComplete → 'playing'.
  // ROOM_RESYNC 응답으로 도착한 GAME_LOAD는 scheduledStartAt이 과거 시각이라
  // 슬롯/포탈 애니메이션을 스킵하고 바로 playing으로 진입한다.
  const advanceToNextGame = useCallback((force = false) => {
    const next = useRoomStore.getState().currentGameLoad;
    if (!next) return;
    setPhase((prev) => {
      // force=false에서만 결과 phase 중 advance 보류 (마운트 직후 force=false로 들어오는 케이스 보호).
      if (
        !force &&
        (prev.kind === "minigame-result" || prev.kind === "between-games")
      ) {
        return prev;
      }
      const GameComponent = GAME_REGISTRY[next.gameType] ?? PlaceholderGame;
      pendingHistoriesRef.current = next.gameHistories ?? [];
      useRoomStore.getState().setCurrentGameLoad(null);

      // resync 케이스: scheduledStartAt이 이미 지났으면 슬롯/포탈 스킵하고 즉시 playing.
      const isResync =
        typeof next.scheduledStartAt === "number" &&
        next.scheduledStartAt < Date.now();
      if (isResync) {
        // 헤더 진행도도 즉시 갱신 (슬롯 spoiler 우려 무관 — 이미 게임 진행 중)
        setGameHistorys(pendingHistoriesRef.current);
        return {
          kind: "playing",
          GameComponent,
          gameType: next.gameType,
          timer: next.timer,
          config: next.config,
          players: playersRef.current,
        };
      }

      // 헤더 갱신은 슬롯/포탈이 끝나고 enterPlaying에서 적용 (슬롯 결과 spoiler 방지)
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

  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);

  // 게임 도중 이탈 — ROOM_LEAVE publish 후 store.clear()로 socket lifecycle을 정리한다.
  // store.clear()로 roomId가 null이 되면 useSocketLifecycle cleanup이 client.deactivate() 호출 →
  // BE 각 게임의 *DisconnectListener가 이 user를 "제출 완료"로 카운트해 라운드 진행을 막지 않음.
  const handleLeave = useCallback(() => {
    const c = useSocketStore.getState().client;
    if (c?.connected && roomId) {
      c.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({ eventType: "ROOM_LEAVE", payload: null }),
      });
    }
    useRoomStore.getState().clear();
    navigate("/rooms");
  }, [roomId, navigate]);

  // 모달 열려있을 때 ESC로 닫기 — 게임 입력과 충돌하지 않도록 모달 활성 시에만 등록.
  useEffect(() => {
    if (!leaveConfirmOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLeaveConfirmOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [leaveConfirmOpen]);

  const currentGameLoad = useRoomStore((s) => s.currentGameLoad);
  // currentGameLoad는 advanceToNextGame에서 즉시 null로 비워지므로 마지막 게임 판정용으로 ref에 보존.
  const lastGameOrderRef = useRef<{ order: number; total: number } | null>(
    null,
  );
  // 직전 between-games에서 본 내 누적 rank — between-games 진입 시 슬라이드 애니 기준.
  const prevMyRankRef = useRef<number | null>(null);
  // 다음 게임이 실제 시작되는 절대 epoch ms — 슬롯/포탈 deadline + 게임 모듈 mount 시점 결정.
  // 1차 소스: GAME_LOAD payload (BE Option C 적용 시). 2차 fallback: *_START 이벤트 listener.
  const [scheduledStartAt, setScheduledStartAt] = useState<number | null>(null);
  useEffect(() => {
    if (!currentGameLoad) return;
    lastGameOrderRef.current = {
      order: currentGameLoad.currentGameOrder,
      total: currentGameLoad.totalGameCount,
    };
    // 다음 게임 chunk 미리 다운로드 — 슬롯+포탈(9.4s) 동안 백그라운드 적재. mount 시 Suspense fallback 회피.
    preloadGameModule(currentGameLoad.gameType);
    // 공통 자산(워프 영상/음원 + 슬롯 아이콘) — 모든 라운드에 필요.
    preloadCommonAssets();
    // 이번 라운드에 결정된 그 게임의 자산만 prefetch — 슬롯+포탈 9.4s 동안 백그라운드 적재 →
    // 게임 mount 시점에 캐시 적중. 모든 게임 자산을 미리 받는 건 낭비 (그 게임이 뽑힐지 랜덤).
    preloadGameAssets(currentGameLoad.gameType);
    // BE가 GAME_LOAD payload에 scheduledStartAt 포함 — 단일 소스. 슬롯/포탈 deadline으로 사용.
    setScheduledStartAt(currentGameLoad.scheduledStartAt ?? null);
    advanceToNextGame(true);
  }, [currentGameLoad, advanceToNextGame]);

  // 방 브로드캐스트 이벤트 listener 등록.
  // GAME_LOAD는 useSocketLifecycle이 store에 저장 → useEffect[currentGameLoad]에서 advanceToNextGame이 처리하므로 여기선 다루지 않음.
  const handlerRef = useRef<(event: SocketEvent) => void>(() => {});
  handlerRef.current = (event) => {
    if (event.eventType === "GAME_INTERMEDIATE_RANK") {
      // BE가 sequential rank(1,2,3,4,5)로 보낼 수 있어 FE에서 1224 보정 — 동점은 같은 등수.
      const ranks = computeRanks1224(event.payload as RankEntry[]);
      setLiveRanking(ranks);
      // 마지막 게임이면 곧 GAME_END으로 ResultPage 직행 → 누적 집계 화면 생략
      const order = lastGameOrderRef.current;
      const isLastGame = order !== null && order.order === order.total;
      if (isLastGame) return;

      const me = ranks.find((r) => r.nickname === (nickname ?? ""));
      const myNewRank = me?.rank ?? 0;
      const leaderboard: RankPayload = {
        rank: myNewRank,
        score: me?.score ?? 0,
        participants: ranks,
      };
      // 직전 라운드 rank를 캡처해 슬라이드 애니메이션의 시작점으로 전달.
      const myRankAnimFrom = prevMyRankRef.current;
      prevMyRankRef.current = myNewRank;
      setPhase({ kind: "between-games", leaderboard, myRankAnimFrom });
      // between-games 종료는 GAME_LOAD 도착(useEffect[currentGameLoad])이 트리거 — fixed timer 사용 안 함.
    }

    if (event.eventType === "GAME_END") {
      const ranks = computeRanks1224(event.payload as RankEntry[]);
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
    // 각 게임 모듈이 자체 {GAME}_END_MINIGAME 이벤트를 따로 보내므로 wrapper의 generic publish는
    // 불필요 + BE enum에 "END_MINIGAME" 없음(deserialize 에러 발생). 제거.
    void score;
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

      {phase.kind !== "warping" && (
        <GameHistoryBar
          histories={gameHistories}
          total={gameCount}
          onLeaveClick={() => setLeaveConfirmOpen(true)}
        />
      )}

      <main className="relative z-10 flex-1 flex items-center justify-center px-6 pt-2 pb-6 min-h-0">
        <AnimatePresence mode="wait">
          {/* ── 게임 로딩 중 ── */}
          {phase.kind === "loading" && (
            <motion.div
              key="loading"
              className="absolute inset-0 pointer-events-none"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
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
            >
              <SlotReveal
                gameType={phase.gameType}
                gameTitle={phase.gameTitle}
                durationMs={2500}
                deadlineMs={scheduledStartAt}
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
            >
              <PortalTransition
                durationMs={PORTAL_DURATION_MS}
                deadlineMs={scheduledStartAt}
                onComplete={enterPlaying}
              />
            </motion.div>
          )}

          {/* ── 게임 플레이 (16:9) ── */}

          {phase.kind === "playing" && (
            <motion.div
              key="playing"
              className="relative aspect-video overflow-hidden"
              style={{
                width:
                  "min(calc(100vw - 48px), 1280px, calc((100vh - 200px) * 16 / 9))",
              }}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
            >
              <div
                className="absolute inset-0"
                style={{ transform: "translateZ(0)", contain: "paint" }}
              >
                <Suspense fallback={<WaitingForOthers />}>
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
          {/* 게임이 onEnd에 finalRanking을 보낸 경우에만 노출.
              다음 BE 이벤트(GAME_INTERMEDIATE_RANK / GAME_END) 도착 즉시 다음 화면으로 전환. */}
          {phase.kind === "minigame-result" && (
            <motion.div
              key="minigame-result"
              className="flex flex-col items-center justify-center gap-8 px-8"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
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
              <p className="text-white/30 text-sm">다음 차원 대기 중...</p>
            </motion.div>
          )}

          {/* ── 중간 리더보드 — 차원 누적 랭킹 ── */}
          {phase.kind === "between-games" && (
            <motion.div
              key="between-games"
              className="relative w-full max-w-2xl rounded-[28px] bg-white/3 border border-white/10 backdrop-blur-2xl p-12 flex flex-col gap-8 shadow-[0_8px_60px_rgba(168,85,247,0.12)] overflow-hidden"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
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

              {/* 내 순위 강조 — 순위 밖으로 밀려도 큰 숫자 옆 인디케이터로 변화 인지 가능. */}
              <div className="flex flex-col items-center gap-1">
                <span className="text-purple-200/50 text-[0.9rem] tracking-[0.35em] uppercase">
                  누적 순위
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-7xl font-extralight text-white tabular-nums [text-shadow:0_2px_24px_rgba(168,85,247,0.45)]">
                    {phase.leaderboard.rank}
                  </span>
                  <span className="text-7xl font-extralight text-purple-200/70">
                    위
                  </span>
                  {/* rank 변화 인디케이터 — 오르면 빨강 ▲, 내리면 파랑 ▼ */}
                  {phase.myRankAnimFrom != null &&
                    phase.myRankAnimFrom !== phase.leaderboard.rank && (
                      <motion.span
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.3, duration: 0.45 }}
                        className={[
                          "inline-flex items-baseline text-2xl font-bold tabular-nums",
                          phase.myRankAnimFrom > phase.leaderboard.rank
                            ? "text-red-400 [text-shadow:0_0_14px_rgba(248,113,113,0.6)]"
                            : "text-blue-400 [text-shadow:0_0_14px_rgba(96,165,250,0.6)]",
                        ].join(" ")}
                      >
                        {phase.myRankAnimFrom > phase.leaderboard.rank
                          ? "▲ "
                          : "▼ "}
                        {Math.abs(
                          phase.myRankAnimFrom - phase.leaderboard.rank,
                        )}
                      </motion.span>
                    )}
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
                myRankAnimFrom={phase.myRankAnimFrom}
              />

              <p className="text-purple-300/40 text-[0.8rem] tracking-[0.35em] uppercase text-center">
                다음 차원 대기 중...
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* 이탈 확인 모달 */}
      <AnimatePresence>
        {leaveConfirmOpen && (
          <motion.div
            key="leave-confirm-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => setLeaveConfirmOpen(false)}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 8 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-[min(92vw,440px)] rounded-3xl border border-rose-300/25 bg-linear-to-br from-indigo-950/85 via-purple-950/75 to-slate-950/85 backdrop-blur-2xl p-9 flex flex-col gap-7 shadow-[0_8px_60px_rgba(244,63,94,0.18),inset_0_0_40px_rgba(168,85,247,0.06)]"
            >
              <span className="pointer-events-none absolute inset-x-12 top-0 h-px bg-linear-to-r from-transparent via-rose-300/50 to-transparent" />

              <div className="flex flex-col items-center gap-3">
                <div className="flex items-center gap-2.5">
                  <motion.span
                    className="w-1.5 h-1.5 rounded-full bg-rose-300 shrink-0"
                    animate={{ opacity: [1, 0.3, 1] }}
                    transition={{ duration: 1.6, repeat: Infinity }}
                  />
                  <p className="text-rose-200/80 text-[0.7rem] tracking-[0.4em] font-medium uppercase">
                    차원 이탈 경고
                  </p>
                </div>
                <p className="text-xl text-white text-center tracking-wide [text-shadow:0_0_14px_rgba(244,63,94,0.35)]">
                  진행 중인 게임에서
                  <br />
                  이탈하시겠습니까?
                </p>
                <p className="text-purple-200/55 text-sm text-center leading-relaxed">
                  지금까지의 점수가 사라지고
                  <br />이 차원으로 다시 돌아올 수 없습니다.
                </p>
              </div>

              <div className="h-px bg-linear-to-r from-transparent via-white/15 to-transparent" />

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setLeaveConfirmOpen(false)}
                  className="flex-1 py-3 rounded-xl border border-white/15 text-white/70 hover:border-white/30 hover:text-white hover:bg-white/5 transition tracking-[0.15em] text-sm font-semibold"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={handleLeave}
                  className="flex-1 py-3 rounded-xl border-2 border-rose-400/50 bg-rose-500/15 text-rose-100 hover:border-rose-300/80 hover:bg-rose-500/30 hover:shadow-[0_0_20px_rgba(244,63,94,0.35)] transition tracking-[0.15em] text-sm font-semibold"
                >
                  이탈
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
              const targetGameType = "FROG_HOP";
              const store = useRoomStore.getState();
              store.setRoom(store.roomId ?? "dev", store.title ?? "DEV", 10);
              store.setCurrentGameLoad({
                currentGameOrder: 5,
                totalGameCount: 10,
                gameId: 0,
                gameType: targetGameType,
                title: "DEV",
                description: "",
                estimatedSeconds: 30,
                timer: mockTimer,
                config: "",
                author: "",
                gameHistories: [
                  "BUBBLE_BOOM",
                  "MZ_TYPING",
                  "SPELL_CASTING",
                  "CARROT_RAID",
                  targetGameType,
                ],
                // 슬롯+포탈(9.4s) 끝나는 시점을 deadline으로 — 게임 모듈 mount 시점에 도달.
                scheduledStartAt: Date.now() + 10_000,
              });
            }}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 transition"
          >
            GAME_LOAD 시뮬
          </button>
          {/* INTERMEDIATE_RANK 시뮬 — 내 rank를 다르게 두 버튼으로 분리해서 슬라이드 애니메이션 테스트 가능. */}
          {[
            { label: "1위", myRank: 1 },
            { label: "3위", myRank: 3 },
            { label: "5위", myRank: 5 },
          ].map(({ label, myRank }) => (
            <button
              key={myRank}
              onClick={() => {
                const me = nickname ?? "나";
                const others = [
                  { nickname: "우주인#9999", baseScore: 1500 },
                  { nickname: "플레이어#1234", baseScore: 1200 },
                  { nickname: "은하수#42", baseScore: 1000 },
                  { nickname: "별나라#777", baseScore: 800 },
                ];
                const myScore = 2000 - (myRank - 1) * 220;
                // me를 myRank 위치에 끼워넣고 나머지 점수는 그대로
                const allWithScore = [
                  ...others.map((o) => ({
                    nickname: o.nickname,
                    score: o.baseScore,
                  })),
                  { nickname: me, score: myScore },
                ].sort((a, b) => b.score - a.score);
                const participants = allWithScore.map((p, i) => ({
                  ...p,
                  rank: i + 1,
                }));
                const meEntry = participants.find((p) => p.nickname === me);
                const mockRank: RankPayload = {
                  rank: meEntry?.rank ?? myRank,
                  score: meEntry?.score ?? myScore,
                  participants,
                };
                const myRankAnimFrom = prevMyRankRef.current;
                prevMyRankRef.current = mockRank.rank;
                setPhase({
                  kind: "between-games",
                  leaderboard: mockRank,
                  myRankAnimFrom,
                });
                setTimeout(() => setPhase({ kind: "loading" }), 5000);
              }}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 transition text-left"
            >
              INTERMEDIATE_RANK ({label})
            </button>
          ))}
          <button
            onClick={() =>
              navigate(`/rooms/${roomId}/result`, {
                state: {
                  title: "테스트 방",
                  rank: 5,
                  score: 1180,
                  // 1등 동점 2명 → 2등 없음 → 3등 1명 → 4-10등 (1224 ranking)
                  participants: [
                    { nickname: "우주인#9999", rank: 1, score: 2500 },
                    { nickname: "플레이어#1234", rank: 1, score: 2500 },
                    { nickname: "별빛여행자", rank: 3, score: 1450 },
                    { nickname: "은하방랑자", rank: 4, score: 1320 },
                    { nickname: nickname ?? "나", rank: 5, score: 1180 },
                    { nickname: "성운지기", rank: 6, score: 1020 },
                    { nickname: "블랙홀러버", rank: 7, score: 880 },
                    { nickname: "초신성", rank: 8, score: 720 },
                    { nickname: "행성탐험가", rank: 9, score: 540 },
                    { nickname: "혜성캐처", rank: 10, score: 320 },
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
  onLeaveClick,
}: {
  histories: string[];
  total: number;
  onLeaveClick: () => void;
}) {
  const currentIdx = histories.length - 1;
  const safeTotal = Math.max(total, histories.length, 1);
  // ROOM_JOIN/ROOM_LEAVE 가 자동으로 participants 갱신 (socketBoot.ts) — 이탈 시 1명 감소 즉시 반영.
  const participantCount = useRoomStore((s) => s.participants.length);

  return (
    <header className="relative z-10 flex items-center justify-center gap-4 px-8 py-7 border-b border-white/10 bg-black/30 backdrop-blur-sm">
      {/* 참여 인원 — 이탈 버튼 반대편(왼쪽). ROOM_LEAVE 즉시 반영. */}
      <div className="absolute left-8 top-1/2 -translate-y-1/2 flex items-center gap-2 px-4 py-2 rounded-lg border border-purple-300/25 bg-purple-500/5 backdrop-blur-sm">
        <span className="text-purple-200/60 text-[10px] tracking-[0.25em]">
          참여
        </span>
        <span className="text-purple-100 font-bold tabular-nums text-sm">
          {participantCount}
          <span className="text-purple-200/40 text-xs ml-0.5">명</span>
        </span>
      </div>
      {/* 이탈 버튼 — absolute로 띄워서 portal 중앙 정렬에 영향 없음 */}
      <button
        type="button"
        onClick={onLeaveClick}
        className="absolute right-8 top-1/2 -translate-y-1/2 px-4 py-2 rounded-lg border border-rose-400/30 bg-rose-500/5 text-rose-200/80 hover:border-rose-300/60 hover:text-rose-100 hover:bg-rose-500/15 transition text-sm tracking-wider font-semibold backdrop-blur-sm"
      >
        ← 이탈
      </button>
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
        const logo = gameType ? getGameLogo(gameType) : null;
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
            {/* 차원이동 portal — 흐릿한 halo + 회전 conic ring + 호흡하는 본체.
                hover 시 한국어 게임명 툴팁 — 로고 아래에 표시 (헤더 위로 잘림 방지). */}
            <div className="relative w-16 h-16 group">
              {gameType && (
                <div
                  role="tooltip"
                  className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-full mt-3 px-3 py-1.5 rounded-lg bg-black/90 border border-purple-300/30 text-white text-xs font-medium tracking-wide whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150 shadow-[0_4px_16px_rgba(0,0,0,0.5)] z-50"
                >
                  <span className="absolute left-1/2 -translate-x-1/2 -top-1 w-2 h-2 bg-black/90 border-l border-t border-purple-300/30 rotate-45" />
                  {GAME_META[gameType]?.ko ?? gameType}
                </div>
              )}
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

// 한 row 높이 (px) — gap-1.5(6px) + py-2.5(20px) + content(~20px) = ~46-52px.
// 정확히 측정하지 않고 시각적으로 자연스러운 슬라이드 거리 위해 고정값 사용.
const RANK_ROW_HEIGHT_PX = 50;

function RankTable({
  entries,
  myNickname,
  myRankAnimFrom,
}: {
  entries: RankEntry[];
  myNickname: string;
  // 직전 between-games의 내 누적 rank — 이번 라운드와 다르면 내 row가 옛 위치 → 새 위치로 슬라이드.
  // null/undefined = 첫 라운드 또는 비교 대상 없음 (애니메이션 생략).
  myRankAnimFrom?: number | null;
}) {
  // 모든 랭킹 표시는 10명 cap + 스크롤 없음 — 사용자 피드백 통일.
  const top10 = entries.slice(0, 10);
  return (
    <div className="w-full flex flex-col gap-1.5">
      {top10.map((e) => {
        const isMe = e.nickname === myNickname;
        const isTop3 = e.rank <= 3;
        // delta = 옛 rank - 새 rank (양수=올라옴, 음수=내려감, 0=변동 없음 또는 비교 대상 없음)
        const rankDelta =
          isMe && myRankAnimFrom != null && myRankAnimFrom !== e.rank
            ? myRankAnimFrom - e.rank
            : 0;
        const rowClassName = [
          "grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border px-4 py-2.5",
          isMe
            ? "border-white/30 bg-white/8 shadow-[0_0_20px_rgba(216,180,254,0.18)]"
            : isTop3
              ? "border-white/15 bg-white/3"
              : "border-white/8 bg-transparent",
        ].join(" ");
        const rowContent = (
          <>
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
            <span className="flex items-baseline gap-2">
              <span
                className={[
                  "text-base tabular-nums",
                  isMe ? "text-white font-semibold" : "text-purple-200/70",
                ].join(" ")}
              >
                {e.score.toLocaleString()}
              </span>
              {/* 내 row의 rank 변화 인디케이터 — 오르면 빨강 ▲, 내리면 파랑 ▼ */}
              {rankDelta !== 0 && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.3, duration: 0.4 }}
                  className={[
                    "inline-flex items-center text-sm font-bold tabular-nums",
                    rankDelta > 0
                      ? "text-red-400 [text-shadow:0_0_10px_rgba(248,113,113,0.55)]"
                      : "text-blue-400 [text-shadow:0_0_10px_rgba(96,165,250,0.55)]",
                  ].join(" ")}
                >
                  {rankDelta > 0 ? "▲" : "▼"}
                  {Math.abs(rankDelta)}
                </motion.span>
              )}
            </span>
          </>
        );

        // 내 row이고 rank 변화가 있을 때만 슬라이드 애니메이션 — 다른 row는 일반 div로 즉시 새 위치 snap.
        if (rankDelta !== 0) {
          const initialY = rankDelta * RANK_ROW_HEIGHT_PX;
          return (
            <motion.div
              key={e.nickname}
              className={rowClassName}
              initial={{ y: initialY }}
              animate={{ y: 0 }}
              transition={{
                duration: 0.7,
                ease: [0.16, 1, 0.3, 1],
                delay: 0.3,
              }}
            >
              {rowContent}
            </motion.div>
          );
        }
        return (
          <div key={e.nickname} className={`${rowClassName} transition`}>
            {rowContent}
          </div>
        );
      })}
    </div>
  );
}

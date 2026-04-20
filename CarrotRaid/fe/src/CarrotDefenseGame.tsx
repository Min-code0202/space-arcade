import { useEffect, useRef, useState } from "react";

import { GameHUD } from "./components/GameHUD";
import { HammerCursor } from "./components/HammerCursor";
import { Phase1HoleGrid } from "./components/Phase1HoleGrid";
import { Phase2SpawnLayer } from "./components/Phase2SpawnLayer";
import { PhaseOverlay } from "./components/PhaseOverlay";
import { GAME_ASSETS } from "./config/gameAssets";
import { GAME_TITLE, SCORE_RULES } from "./config/gameConfig";
import { useCarrotDefenseGame } from "./hooks/useCarrotDefenseGame";
import { useHammerCursor } from "./hooks/useHammerCursor";
import type {
  CarrotDefenseGameProps,
  CharacterType,
  GameResult,
  Point,
  Size,
} from "./types/game";

const DEFAULT_SIZE: Size = {
  width: 0,
  height: 0,
};

const RANKING_PREVIEW = [
  { id: "rank-1", name: "당근킹", score: 910 },
  { id: "rank-2", name: "해머킹", score: 900 },
  { id: "rank-3", name: "토끼달려", score: 720 },
  { id: "rank-4", name: "나야", score: 610 },
  { id: "rank-5", name: "빨리치는사람", score: 500 },
  { id: "rank-6", name: "오랜지", score: 400 },
  { id: "rank-7", name: "트랩", score: 300 },
  { id: "rank-8", name: "잘좀하자", score: 200 },
  { id: "rank-9", name: "저예요", score: 100 },
  { id: "rank-10", name: "효니", score: 50 },
] as const;

type FloatingScoreTone = "good" | "bad";

type FloatingScore = {
  id: number;
  value: number;
  combo: number;
  x: number;
  y: number;
  tone: FloatingScoreTone;
  stage: "enter" | "active" | "exit";
};

function buildPreviewRanking(currentScore: number) {
  return [...RANKING_PREVIEW, { id: "me", name: "Me", score: currentScore }]
    .sort((left, right) => right.score - left.score)
    .map((entry, index) => ({
      ...entry,
      rank: index + 1,
      isCurrentUser: entry.id === "me",
    }));
}

function buildDisplayedRanking(
  ranking: Array<{
    id: string;
    name: string;
    score: number;
    rank: number;
    isCurrentUser: boolean;
  }>,
) {
  const myEntry = ranking.find((entry) => entry.isCurrentUser);

  if (!myEntry || myEntry.rank <= 5) {
    return ranking.slice(0, 5);
  }

  return [...ranking.slice(0, 5), myEntry];
}

export function CarrotDefenseGame({
  onFinish,
  className,
}: CarrotDefenseGameProps) {
  const playAreaRef = useRef<HTMLDivElement | null>(null);
  const [playAreaSize, setPlayAreaSize] = useState<Size>(DEFAULT_SIZE);
  const [floatingScores, setFloatingScores] = useState<FloatingScore[]>([]);
  const floatingScoreIdRef = useRef(0);
  const floatingScoreTimersRef = useRef<number[]>([]);
  const floatingScoreFramesRef = useRef<number[]>([]);
  const hammerCursor = useHammerCursor(playAreaRef);
  const game = useCarrotDefenseGame({
    playAreaSize,
    onFinish,
  });
  const ranking = buildPreviewRanking(game.score);
  const myRanking = ranking.find((entry) => entry.isCurrentUser);
  const displayedRanking = buildDisplayedRanking(ranking);
  const isCurrentUserTopFive =
    (myRanking?.rank ?? Number.POSITIVE_INFINITY) <= 5;

  useEffect(() => {
    const playArea = playAreaRef.current;
    if (!playArea) {
      return;
    }

    const updateSize = () => {
      setPlayAreaSize({
        width: playArea.clientWidth,
        height: playArea.clientHeight,
      });
    };

    updateSize();

    const observer = new ResizeObserver(() => {
      updateSize();
    });

    observer.observe(playArea);

    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    return () => {
      floatingScoreTimersRef.current.forEach((timerId) => {
        window.clearTimeout(timerId);
      });
      floatingScoreFramesRef.current.forEach((frameId) => {
        window.cancelAnimationFrame(frameId);
      });
    };
  }, []);

  function showFloatingScore(type: CharacterType, point: Point, combo: number) {
    const playArea = playAreaRef.current;
    if (!playArea) {
      return;
    }

    const rect = playArea.getBoundingClientRect();
    const id = floatingScoreIdRef.current++;
    const tone: FloatingScoreTone = type === "rabbit" ? "good" : "bad";
    const displayValue =
      type === "rabbit" ? SCORE_RULES.rabbitBase : SCORE_RULES.foxPenalty;

    setFloatingScores((current) => [
      ...current,
      {
        id,
        value: displayValue,
        combo,
        x: point.x - rect.left,
        y: point.y - rect.top,
        tone,
        stage: "enter",
      },
    ]);

    const activateFrame = window.requestAnimationFrame(() => {
      setFloatingScores((current) =>
        current.map((item) =>
          item.id === id ? { ...item, stage: "active" } : item,
        ),
      );
    });
    floatingScoreFramesRef.current.push(activateFrame);

    const exitTimer = window.setTimeout(() => {
      setFloatingScores((current) =>
        current.map((item) =>
          item.id === id ? { ...item, stage: "exit" } : item,
        ),
      );
    }, 360);

    const removeTimer = window.setTimeout(() => {
      setFloatingScores((current) => current.filter((item) => item.id !== id));
    }, 760);

    floatingScoreTimersRef.current.push(exitTimer, removeTimer);
  }

  function handlePhase1Hit(
    entityId: string,
    point: Point,
    type: CharacterType,
  ) {
    const hitResult = game.hitPhase1Entity(entityId);
    if (hitResult) {
      showFloatingScore(type, point, hitResult.nextCombo);
    }
  }

  function handlePhase2Hit(
    entityId: string,
    point: Point,
    type: CharacterType,
  ) {
    const hitResult = game.hitPhase2Entity(entityId);
    if (hitResult) {
      showFloatingScore(type, point, hitResult.nextCombo);
    }
  }

  return (
    <div
      className={[
        "min-h-screen cursor-none p-4 text-[#1c1208] md:p-6 [&_*]:cursor-none",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <section className="mx-auto grid w-full max-w-[1320px] gap-[18px]">
        <div
          className="relative flex aspect-[16/9] flex-col gap-5 overflow-hidden rounded-[32px] border border-white/25 p-4 shadow-[0_34px_88px_rgba(56,28,8,0.18)] md:p-[22px] max-[860px]:min-h-screen max-[860px]:aspect-auto"
          style={{
            backgroundImage: `linear-gradient(rgba(66, 39, 16, 0.14), rgba(66, 39, 16, 0.08)), url(${GAME_ASSETS.background})`,
            backgroundPosition: "center",
            backgroundSize: "cover",
          }}
        >
          <div className="relative z-[2] flex items-start justify-between gap-6 px-6 py-5 max-[1100px]:flex-col">
            <div className="min-w-0">
              <h1
                className="m-0 text-[clamp(2.5rem,4.6vw,4.8rem)] leading-[0.9] tracking-[-0.03em] text-[#fff7df]"
                style={{
                  textShadow:
                    "-3px 0 0 rgba(88,54,32,0.82), 0 3px 0 rgba(88,54,32,0.82), 3px 0 0 rgba(88,54,32,0.82), 0 10px 20px rgba(65,38,18,0.18)",
                }}
              >
                {GAME_TITLE}
              </h1>
              <p className="mt-3 max-w-[680px] text-[0.98rem] leading-[1.55] text-[#fce3d2]">
                당근을 훔치는 토끼를 잡으세요! 우리를 도와줄 여우는 잡으면
                안돼요!
              </p>
            </div>

            <div className="shrink-0 max-[1100px]:w-full">
              <GameHUD
                timeRemainingMs={
                  game.phase === "phase1" || game.phase === "phase2"
                    ? game.timeRemainingMs
                    : 0
                }
                score={game.score}
              />
            </div>
          </div>

          <div className="relative z-[2] grid min-h-0 flex-1 grid-cols-[236px_minmax(0,1fr)] gap-4 max-[1100px]:grid-cols-[214px_minmax(0,1fr)] max-[860px]:grid-cols-1">
            <aside className="min-h-0 self-start max-[860px]:order-2">
              <div className="flex flex-col gap-3 rounded-[28px] border-2 border-[#ffe6ba]/15 bg-[linear-gradient(180deg,rgba(120,72,23,0.88),rgba(76,45,14,0.9))] px-4 pb-4 pt-4 text-[#fff4cf] shadow-[0_16px_36px_rgba(59,31,10,0.18),inset_0_2px_0_rgba(255,255,255,0.14)]">
                <p className="m-0 text-[0.72rem] tracking-[0.14em] text-[#ffd87c]/85">
                  실시간 랭킹
                </p>
                <div className="flex items-end justify-between gap-[10px] rounded-[18px] border border-[#ffebc4]/15 bg-white/10 px-3 py-[10px]">
                  <span className="text-[0.78rem] text-[#ffeecf]/80">
                    내 순위
                  </span>
                  <strong
                    className={[
                      "text-[1.45rem]",
                      isCurrentUserTopFive
                        ? "text-[#d9fff0]"
                        : "text-[#fff9d9]",
                    ].join(" ")}
                    style={{
                      textShadow: isCurrentUserTopFive
                        ? "-2px 0 0 rgba(20,88,60,0.92), 0 2px 0 rgba(20,88,60,0.92), 0 8px 18px rgba(10,44,31,0.2)"
                        : "-2px 0 0 rgba(106,60,20,0.9), 0 2px 0 rgba(106,60,20,0.9)",
                    }}
                  >
                    #{myRanking?.rank ?? "-"}
                  </strong>
                </div>

                <ol className="m-0 grid list-none gap-[6px] p-0">
                  {displayedRanking.map((entry) => (
                    <li
                      key={entry.id}
                      className={[
                        "grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-[8px] rounded-[14px] px-[10px] py-[8px]",
                        entry.isCurrentUser
                          ? isCurrentUserTopFive
                            ? "bg-[linear-gradient(180deg,rgba(165,255,214,0.94),rgba(91,228,183,0.96))] text-[#0f5138]"
                            : "bg-[linear-gradient(180deg,rgba(255,196,94,0.9),rgba(255,143,76,0.92))] text-[#5e2f0e]"
                          : "bg-white/10 text-[#fff4cf]",
                      ].join(" ")}
                    >
                      <span
                        className={[
                          "inline-grid h-6 w-6 place-items-center rounded-full text-[0.72rem]",
                          entry.isCurrentUser
                            ? isCurrentUserTopFive
                              ? "bg-[#effff6]/72 text-[#17573d]"
                              : "bg-[#fff8df]/60"
                            : "bg-white/15",
                        ].join(" ")}
                      >
                        {entry.rank}
                      </span>
                      <span className="min-w-0 truncate text-[0.84rem]">
                        {entry.name}
                      </span>
                      <strong className="text-[0.82rem]">{entry.score}</strong>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="pointer-events-none flex justify-center pt-3">
                <img
                  src={GAME_ASSETS.basket}
                  alt=""
                  className="block w-full max-w-[132px] select-none opacity-95"
                  draggable={false}
                />
              </div>
            </aside>

            <div className="grid self-start items-start max-[860px]:order-1">
              <div className="w-full self-start">
                <div
                  ref={playAreaRef}
                  className="relative aspect-[16/9] w-full overflow-hidden rounded-[28px] border border-white/20 shadow-[0_20px_42px_rgba(55,28,9,0.14)]"
                >
                  <div className="pointer-events-none absolute bottom-[42px] left-[14px] z-[1] w-[min(11vw,110px)] rotate-[-14deg] opacity-95">
                    <img
                      src={GAME_ASSETS.carrot}
                      alt=""
                      className="block w-full select-none"
                      draggable={false}
                    />
                  </div>
                  <div className="pointer-events-none absolute bottom-8 right-[154px] z-[1] w-[min(10vw,96px)] rotate-[16deg] opacity-95">
                    <img
                      src={GAME_ASSETS.carrot}
                      alt=""
                      className="block w-full select-none"
                      draggable={false}
                    />
                  </div>

                  <div className="absolute inset-0 px-6 pb-6 pt-6 max-[860px]:px-[14px] max-[860px]:pb-[18px] max-[860px]:pt-[18px]">
                    {game.phase !== "phase2" ? (
                      <Phase1HoleGrid
                        slots={game.phase1Slots}
                        onEntityHit={handlePhase1Hit}
                      />
                    ) : null}

                    {game.phase === "phase2" ? (
                      <Phase2SpawnLayer
                        entities={game.phase2Entities}
                        onEntityHit={handlePhase2Hit}
                      />
                    ) : null}
                  </div>

                  <div className="pointer-events-none absolute inset-0 z-[6]">
                    {floatingScores.map((item) => {
                      const scoreStageClass =
                        item.stage === "enter"
                          ? "translate-y-1 scale-75 opacity-0"
                          : item.stage === "active"
                            ? "-translate-y-6 scale-100 opacity-100"
                            : "-translate-y-12 scale-[1.08] opacity-0";

                      const comboStageClass =
                        item.stage === "enter"
                          ? "translate-x-0 translate-y-2 scale-90 opacity-0"
                          : item.stage === "active"
                            ? "translate-x-4 -translate-y-2 scale-100 opacity-100"
                            : "translate-x-8 -translate-y-7 scale-[1.04] opacity-0";

                      return (
                        <div key={item.id} className="absolute left-0 top-0">
                          <div
                            className={[
                              "absolute left-0 top-0 -translate-x-1/2 text-center tracking-[0.02em] transition-all duration-300 ease-out",
                              scoreStageClass,
                            ].join(" ")}
                            style={{
                              left: item.x,
                              top: item.y,
                            }}
                          >
                            <div
                              className={[
                                "text-[1.2rem] leading-none",
                                item.tone === "good"
                                  ? "text-[#ffe3a8]"
                                  : "text-[#ffb3c4]",
                              ].join(" ")}
                              style={{
                                textShadow:
                                  item.tone === "good"
                                    ? "-2px 0 0 rgba(115, 58, 18, 0.9), 0 2px 0 rgba(115, 58, 18, 0.9), 0 8px 18px rgba(59, 27, 8, 0.3)"
                                    : "-2px 0 0 rgba(125, 39, 71, 0.9), 0 2px 0 rgba(125, 39, 71, 0.9), 0 8px 18px rgba(63, 16, 34, 0.3)",
                              }}
                            >
                              {item.value > 0 ? `+${item.value}` : item.value}
                            </div>
                          </div>

                          {item.combo > 0 ? (
                            <div
                              className={[
                                "absolute left-0 top-0 whitespace-nowrap transition-all duration-500 ease-out",
                                comboStageClass,
                              ].join(" ")}
                              style={{
                                left: item.x + 34,
                                top: item.y - 10,
                              }}
                            >
                              <div
                                className="text-[0.72rem] uppercase tracking-[0.24em] text-[#c7ffe8]"
                                style={{
                                  textShadow:
                                    "-1px 0 0 rgba(22, 84, 59, 0.92), 0 1px 0 rgba(22, 84, 59, 0.92), 0 5px 10px rgba(10, 38, 27, 0.26)",
                                }}
                              >
                                Combo
                              </div>
                              <div
                                className="mt-0.5 text-[1.38rem] leading-none text-[#8ff6cb]"
                                style={{
                                  textShadow:
                                    "-2px 0 0 rgba(24, 93, 63, 0.92), 0 2px 0 rgba(24, 93, 63, 0.92), 0 8px 16px rgba(12, 44, 31, 0.28)",
                                }}
                              >
                                x{item.combo}
                              </div>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  <PhaseOverlay overlay={game.overlay} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <HammerCursor
        position={hammerCursor.position}
        isVisible={hammerCursor.isVisible}
        swingVariant={hammerCursor.swingVariant}
        impactCount={hammerCursor.impactCount}
      />
    </div>
  );
}

export function createEndMinigamePayload(result: GameResult) {
  return {
    type: "END_MINIGAME" as const,
    payload: {
      score: result.score,
    },
  };
}

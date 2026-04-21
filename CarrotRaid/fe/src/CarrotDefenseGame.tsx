import { useCallback, useEffect, useRef, useState } from "react";

import { GameHUD } from "./components/GameHUD";
import { HammerCursor } from "./components/HammerCursor";
import { Phase1HoleGrid } from "./components/Phase1HoleGrid";
import { Phase2SpawnLayer } from "./components/Phase2SpawnLayer";
import { PhaseOverlay } from "./components/PhaseOverlay";
import { GAME_ASSETS } from "./config/gameAssets";
import { GAME_TITLE, SCORE_RULES } from "./config/gameConfig";
import { useCarrotDefenseGame } from "./hooks/useCarrotDefenseGame";
import { resolvePhase1EntitySize } from "./utils/phase1Layout";
import type {
  CarrotDefenseGameProps,
  CharacterType,
  EndMinigameMessage,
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

const INFO_SCORE_GUIDE = [
  {
    id: "phase1",
    title: "1라운드",
    rabbitScore: SCORE_RULES.phase1.rabbitBase,
    foxScore: SCORE_RULES.phase1.foxPenalty,
  },
  {
    id: "phase2",
    title: "2라운드",
    rabbitScore: SCORE_RULES.phase2.rabbitBase,
    foxScore: SCORE_RULES.phase2.foxPenalty,
  },
] as const;

const INFO_COMBO_GUIDE = "3콤보 +2점, 5콤보 +4점, 7콤보 이상 +6점";

function formatPointLabel(score: number) {
  return `${score > 0 ? `+${score}` : score}점`;
}

type FloatingScoreTone = "good" | "bad";
type ComboTone = "yellow" | "orange" | "pink" | "mint";

type FloatingScore = {
  id: number;
  value: number;
  combo: number;
  comboTone: ComboTone;
  x: number;
  y: number;
  tone: FloatingScoreTone;
  stage: "enter" | "active" | "exit";
};

const COMBO_TONES: ComboTone[] = ["yellow", "orange", "pink", "mint"];
const FLOATING_SCORE_EXIT_DELAY_MS = 620;
const FLOATING_SCORE_REMOVE_DELAY_MS = 1_260;
const FLOATING_SCORE_TRANSITION_CLASS =
  "transition-all duration-[420ms] ease-out";
const COMBO_TRANSITION_CLASS = "transition-all duration-[680ms] ease-out";
const GAME_TITLE_OUTLINE = "rgba(88,54,32,0.82)";

const COMBO_TONE_STYLES: Record<
  ComboTone,
  {
    labelClass: string;
    labelShadow: string;
    valueClass: string;
    valueShadow: string;
  }
> = {
  yellow: {
    labelClass: "text-[#fff1a8]",
    labelShadow:
      "-1px 0 0 rgba(122, 87, 20, 0.92), 0 1px 0 rgba(122, 87, 20, 0.92), 0 5px 10px rgba(59, 40, 8, 0.26)",
    valueClass: "text-[#ffe16b]",
    valueShadow:
      "-2px 0 0 rgba(135, 96, 17, 0.92), 0 2px 0 rgba(135, 96, 17, 0.92), 0 8px 16px rgba(64, 44, 8, 0.28)",
  },
  orange: {
    labelClass: "text-[#ffd3a1]",
    labelShadow:
      "-1px 0 0 rgba(135, 67, 21, 0.92), 0 1px 0 rgba(135, 67, 21, 0.92), 0 5px 10px rgba(63, 28, 10, 0.26)",
    valueClass: "text-[#ffae68]",
    valueShadow:
      "-2px 0 0 rgba(148, 73, 20, 0.92), 0 2px 0 rgba(148, 73, 20, 0.92), 0 8px 16px rgba(68, 30, 9, 0.28)",
  },
  pink: {
    labelClass: "text-[#ffd0e5]",
    labelShadow:
      "-1px 0 0 rgba(124, 42, 86, 0.92), 0 1px 0 rgba(124, 42, 86, 0.92), 0 5px 10px rgba(58, 16, 39, 0.26)",
    valueClass: "text-[#ff9ac8]",
    valueShadow:
      "-2px 0 0 rgba(138, 38, 95, 0.92), 0 2px 0 rgba(138, 38, 95, 0.92), 0 8px 16px rgba(63, 16, 42, 0.28)",
  },
  mint: {
    labelClass: "text-[#c7ffe8]",
    labelShadow:
      "-1px 0 0 rgba(22, 84, 59, 0.92), 0 1px 0 rgba(22, 84, 59, 0.92), 0 5px 10px rgba(10, 38, 27, 0.26)",
    valueClass: "text-[#8ff6cb]",
    valueShadow:
      "-2px 0 0 rgba(24, 93, 63, 0.92), 0 2px 0 rgba(24, 93, 63, 0.92), 0 8px 16px rgba(12, 44, 31, 0.28)",
  },
};

function pickRandomComboTone() {
  return COMBO_TONES[Math.floor(Math.random() * COMBO_TONES.length)];
}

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
  seed,
}: CarrotDefenseGameProps) {
  const playAreaRef = useRef<HTMLDivElement | null>(null);
  const [playAreaSize, setPlayAreaSize] = useState<Size>(DEFAULT_SIZE);
  const [playAreaCenterX, setPlayAreaCenterX] = useState<number | null>(null);
  const [floatingScores, setFloatingScores] = useState<FloatingScore[]>([]);
  const floatingScoreIdRef = useRef(0);
  const floatingScoreTimersRef = useRef<number[]>([]);
  const floatingScoreFramesRef = useRef<number[]>([]);
  const phase1HitHandlerRef = useRef<
    (entityId: string, point: Point, type: CharacterType) => void
  >(() => {});
  const phase2HitHandlerRef = useRef<
    (entityId: string, point: Point, type: CharacterType) => void
  >(() => {});
  const isCompactPlayfield = playAreaSize.width <= 860;
  const playfieldPadding = isCompactPlayfield
    ? { horizontal: 14, top: 18, bottom: 18 }
    : { horizontal: 24, top: 24, bottom: 24 };
  const phaseContentPaddingX = isCompactPlayfield ? 14 : 24;
  const playfieldSize = {
    width: Math.max(0, playAreaSize.width - playfieldPadding.horizontal * 2),
    height: Math.max(
      0,
      playAreaSize.height - playfieldPadding.top - playfieldPadding.bottom,
    ),
  };
  const phase2SpawnAreaSize = {
    width: Math.max(0, playfieldSize.width - phaseContentPaddingX * 2),
    height: playfieldSize.height,
  };
  const phase1EntitySize = resolvePhase1EntitySize(playfieldSize);
  const game = useCarrotDefenseGame({
    playAreaSize: phase2SpawnAreaSize,
    onFinish,
    seed,
  });
  const ranking = buildPreviewRanking(game.score);
  const myRanking = ranking.find((entry) => entry.isCurrentUser);
  const displayedRanking = buildDisplayedRanking(ranking);
  const isCurrentUserTopThree =
    (myRanking?.rank ?? Number.POSITIVE_INFINITY) <= 3;
  const isCurrentUserTopFive =
    (myRanking?.rank ?? Number.POSITIVE_INFINITY) <= 5;
  const showInfoHint = true;
  const animateInfoHint = game.phase === "ready";

  useEffect(() => {
    const playArea = playAreaRef.current;
    if (!playArea) {
      return;
    }

    const updateSize = () => {
      const rect = playArea.getBoundingClientRect();
      setPlayAreaSize({
        width: playArea.clientWidth,
        height: playArea.clientHeight,
      });
      setPlayAreaCenterX(rect.left + rect.width / 2);
    };

    updateSize();

    const observer = new ResizeObserver(() => {
      updateSize();
    });

    observer.observe(playArea);
    window.addEventListener("resize", updateSize);
    window.addEventListener("scroll", updateSize, true);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateSize);
      window.removeEventListener("scroll", updateSize, true);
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

  function showFloatingScore(
    type: CharacterType,
    point: Point,
    combo: number,
    scoreDelta: number,
  ) {
    const playArea = playAreaRef.current;
    if (!playArea) {
      return;
    }

    const rect = playArea.getBoundingClientRect();
    const id = floatingScoreIdRef.current++;
    const tone: FloatingScoreTone = type === "rabbit" ? "good" : "bad";
    const comboTone = pickRandomComboTone();

    setFloatingScores((current) => [
      ...current,
      {
        id,
        value: scoreDelta,
        combo,
        comboTone,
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
    }, FLOATING_SCORE_EXIT_DELAY_MS);

    const removeTimer = window.setTimeout(() => {
      setFloatingScores((current) => current.filter((item) => item.id !== id));
    }, FLOATING_SCORE_REMOVE_DELAY_MS);

    floatingScoreTimersRef.current.push(exitTimer, removeTimer);
  }

  useEffect(() => {
    phase1HitHandlerRef.current = (entityId, point, type) => {
      const hitResult = game.hitPhase1Entity(entityId);
      if (hitResult) {
        const displayScore =
          type === "rabbit"
            ? SCORE_RULES.phase1.rabbitBase
            : SCORE_RULES.phase1.foxPenalty;

        showFloatingScore(type, point, hitResult.nextCombo, displayScore);
      }
    };
  }, [game.hitPhase1Entity]);

  useEffect(() => {
    phase2HitHandlerRef.current = (entityId, point, type) => {
      const hitResult = game.hitPhase2Entity(entityId);
      if (hitResult) {
        const displayScore =
          type === "rabbit"
            ? SCORE_RULES.phase2.rabbitBase
            : SCORE_RULES.phase2.foxPenalty;

        showFloatingScore(type, point, hitResult.nextCombo, displayScore);
      }
    };
  }, [game.hitPhase2Entity]);

  const handlePhase1Hit = useCallback(
    (entityId: string, point: Point, type: CharacterType) => {
      phase1HitHandlerRef.current(entityId, point, type);
    },
    [],
  );

  const handlePhase2Hit = useCallback(
    (entityId: string, point: Point, type: CharacterType) => {
      phase2HitHandlerRef.current(entityId, point, type);
    },
    [],
  );

  return (
    <div
      className={["min-h-screen p-4 text-[#1c1208] md:p-6", className]
        .filter(Boolean)
        .join(" ")}
    >
      <section className="mx-auto grid w-full max-w-330 gap-4">
        <div
          className="relative flex aspect-video flex-col gap-4 overflow-hidden rounded-4xl border border-white/25 p-4 shadow-[0_20px_46px_rgba(56,28,8,0.14)] md:p-5 max-[860px]:min-h-screen max-[860px]:aspect-auto"
          style={{
            backgroundImage: `linear-gradient(rgba(66, 39, 16, 0.14), rgba(66, 39, 16, 0.08)), url(${GAME_ASSETS.background})`,
            backgroundPosition: "center",
            backgroundSize: "cover",
          }}
        >
          <div className="relative z-20 flex items-start justify-between gap-6 px-6 py-5 max-[1100px]:flex-col">
            <div className="min-w-0">
              <div className="relative inline-flex max-w-full items-center gap-3">
                <h1
                  className="m-0 text-[clamp(2.5rem,4.6vw,4.8rem)] leading-[0.9] tracking-[-0.03em] text-[#fff7df]"
                  style={{
                    textShadow: `-3px -3px 0 ${GAME_TITLE_OUTLINE}, 0 -3px 0 ${GAME_TITLE_OUTLINE}, 3px -3px 0 ${GAME_TITLE_OUTLINE}, -3px 0 0 ${GAME_TITLE_OUTLINE}, 3px 0 0 ${GAME_TITLE_OUTLINE}, -3px 3px 0 ${GAME_TITLE_OUTLINE}, 0 3px 0 ${GAME_TITLE_OUTLINE}, 3px 3px 0 ${GAME_TITLE_OUTLINE}, 0 10px 20px rgba(65,38,18,0.18)`,
                  }}
                >
                  {GAME_TITLE}
                </h1>

                <div className="shrink-0">
                  <div className="inline-flex items-center gap-2">
                    <div className="group relative shrink-0">
                      <button
                        type="button"
                        aria-label="점수 산정 안내"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#fff0ca]/70 bg-[radial-gradient(circle_at_30%_30%,rgba(255,251,234,0.98),rgba(255,211,123,0.88))] text-[1.15rem] font-black text-[#714013] shadow-[0_6px_14px_rgba(67,36,10,0.18)] transition duration-200 hover:-translate-y-0.5 hover:scale-[1.03]"
                      >
                        i
                      </button>

                      <div className="pointer-events-none absolute left-full -top-2.5 z-40 ml-3 w-[min(92vw,580px)] translate-x-2 rounded-[20px] border border-[#ffe6bc]/55 bg-[linear-gradient(180deg,rgba(73,42,18,0.97),rgba(47,26,10,0.95))] p-4 text-left text-[#fff3d2] opacity-0 shadow-[0_14px_28px_rgba(34,18,6,0.24)] transition-all duration-200 group-hover:pointer-events-auto group-hover:translate-x-0 group-hover:opacity-100 max-[860px]:left-1/2 max-[860px]:top-full max-[860px]:w-[min(92vw,360px)] max-[860px]:ml-0 max-[860px]:mt-3 max-[860px]:-translate-x-1/2 max-[860px]:translate-y-2 max-[860px]:p-4 max-[860px]:group-hover:translate-y-0">
                        <div className="mt-2 grid grid-cols-2 gap-2 max-[860px]:grid-cols-1">
                          {INFO_SCORE_GUIDE.map((section) => (
                            <div
                              key={section.id}
                              className="rounded-[15px] border border-white/10 bg-white/6 px-3 pt-3 pb-2"
                            >
                              <strong className="block text-[0.9rem] leading-none text-[#fff7df]">
                                {section.title}
                              </strong>
                              <div className="mt-3 grid grid-cols-2">
                                <div className="px-0 py-0.5 text-center">
                                  <img
                                    src={GAME_ASSETS.characters.rabbit.score}
                                    alt="rabbit"
                                    className="mx-auto h-20 w-20 object-contain drop-shadow-[0_12px_14px_rgba(86,49,12,0.22)]"
                                    draggable={false}
                                  />
                                  <strong className="mt-1 block text-[0.96rem] tracking-[-0.01em] text-[#ffe7a8]">
                                    {formatPointLabel(section.rabbitScore)}
                                  </strong>
                                </div>

                                <div className="px-0 py-0.5 text-center">
                                  <img
                                    src={GAME_ASSETS.characters.fox.score}
                                    alt="fox"
                                    className="mx-auto h-20 w-20 object-contain drop-shadow-[0_12px_14px_rgba(86,22,44,0.24)]"
                                    draggable={false}
                                  />
                                  <strong className="mt-1 block text-[0.96rem] tracking-[-0.01em] text-[#ffd0db]">
                                    {formatPointLabel(section.foxScore)}
                                  </strong>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        <p className="mt-2.5 rounded-[14px] border border-[#ffe6bc]/20 bg-black/10 px-3.5 py-2.5 text-[0.77rem] leading-[1.4] text-[#f8e5ba]">
                          {INFO_COMBO_GUIDE}
                        </p>
                      </div>
                    </div>

                    {showInfoHint ? (
                      <div
                        className={[
                          "pointer-events-none relative ml-1 inline-flex items-center rounded-[14px] border border-[#ffe8bb]/42 bg-[linear-gradient(180deg,rgba(88,52,20,0.88),rgba(61,34,12,0.82))] px-3.5 py-2 text-[0.82rem] leading-none text-[#fff0c9] shadow-[0_8px_18px_rgba(48,25,8,0.16)]",
                          animateInfoHint
                            ? "animate-[infoHintPulse_1.15s_ease-in-out_infinite]"
                            : "",
                        ].join(" ")}
                      >
                        <span
                          aria-hidden="true"
                          className="absolute left-[-5px] top-1/2 h-[10px] w-[10px] -translate-y-1/2 rotate-45 border-b border-l border-[#ffe8bb]/42 bg-[rgba(73,42,18,0.9)]"
                        />
                        점수 산정 방식
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
              <p className="mt-3 max-w-170 text-[0.98rem] leading-[1.55] text-[#fce3d2]">
                당근을 훔치는 토끼를 잡으세요! 여우는 잡으면 안돼요!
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

          <div className="relative z-2 grid min-h-0 flex-1 grid-cols-[228px_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-3.5 max-[1100px]:grid-cols-[206px_minmax(0,1fr)] max-[860px]:grid-cols-1">
            <aside className="min-h-0 h-full max-[860px]:order-2">
              <div className="flex flex-col gap-3 rounded-[28px] border-2 border-[#ffe6ba]/15 bg-[linear-gradient(180deg,rgba(120,72,23,0.88),rgba(76,45,14,0.9))] px-4 pb-4 pt-4 text-[#fff4cf]">
                <p className="m-0 text-[0.72rem] tracking-[0.14em] text-[#ffd87c]/85">
                  실시간 랭킹
                </p>
                <div className="flex items-end justify-between gap-2.5 rounded-[18px] border border-[#ffebc4]/15 bg-white/10 px-3 py-[10px]">
                  <span className="text-[0.78rem] text-[#ffeecf]/80">
                    내 순위
                  </span>
                  <strong
                    className={[
                      "text-[1.45rem]",
                      isCurrentUserTopThree
                        ? "text-[#fff0dd]"
                        : isCurrentUserTopFive
                          ? "text-[#d9fff0]"
                          : "text-[#fff9d9]",
                    ].join(" ")}
                    style={{
                      textShadow: isCurrentUserTopThree
                        ? "-2px 0 0 rgba(176,82,56,0.94), 0 2px 0 rgba(176,82,56,0.94), 0 8px 18px rgba(98,34,30,0.24)"
                        : isCurrentUserTopFive
                          ? "-2px 0 0 rgba(20,88,60,0.92), 0 2px 0 rgba(20,88,60,0.92), 0 8px 18px rgba(10,44,31,0.2)"
                          : "-2px 0 0 rgba(106,60,20,0.9), 0 2px 0 rgba(106,60,20,0.9)",
                    }}
                  >
                    #{myRanking?.rank ?? "-"}
                  </strong>
                </div>

                <ol className="m-0 grid list-none gap-1.5 p-0">
                  {displayedRanking.map((entry) => (
                    <li
                      key={entry.id}
                      className={[
                        "grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-2 rounded-[14px] px-2.5 py-2",
                        entry.isCurrentUser
                          ? isCurrentUserTopThree
                            ? "bg-[linear-gradient(180deg,rgba(255,226,196,0.98),rgba(255,150,123,0.98))] text-[#71311f]"
                            : isCurrentUserTopFive
                              ? "bg-[linear-gradient(180deg,rgba(165,255,214,0.94),rgba(91,228,183,0.96))] text-[#0f5138]"
                              : "bg-[linear-gradient(180deg,rgba(255,196,94,0.9),rgba(255,143,76,0.92))] text-[#5e2f0e]"
                          : "bg-white/10 text-[#fff4cf]",
                      ].join(" ")}
                    >
                      <span
                        className={[
                          "inline-grid h-6 w-6 place-items-center rounded-full text-[0.72rem]",
                          entry.isCurrentUser
                            ? isCurrentUserTopThree
                              ? "bg-[#fff3ef]/82 text-[#944136]"
                              : isCurrentUserTopFive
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

              <div className="pointer-events-none flex justify-center pt-2">
                <img
                  src={GAME_ASSETS.basket}
                  alt=""
                  className="block w-full max-w-28 select-none opacity-95"
                  draggable={false}
                />
              </div>
            </aside>

            <div className="min-h-0 h-full max-[860px]:order-1">
              <div className="flex h-full items-start justify-center">
                <div
                  ref={playAreaRef}
                  className="relative aspect-video h-full max-h-full w-full max-w-full cursor-none overflow-hidden rounded-[28px] shadow-[0_5px_12px_rgba(55,28,9,0.08)] **:cursor-none"
                  style={{
                    width: "min(100%, calc(100% - 12px))",
                  }}
                >
                  <div className="absolute inset-0 px-6 max-[860px]:px-3.5">
                    {game.phase !== "phase2" ? (
                      <Phase1HoleGrid
                        slots={game.phase1Slots}
                        onEntityHit={handlePhase1Hit}
                        entitySize={phase1EntitySize}
                      />
                    ) : null}

                    {game.phase === "phase2" ? (
                      <Phase2SpawnLayer
                        entities={game.phase2Entities}
                        onEntityHit={handlePhase2Hit}
                      />
                    ) : null}
                  </div>

                  <div className="pointer-events-none absolute inset-0 z-6">
                    {floatingScores.map((item) => {
                      const comboToneStyle = COMBO_TONE_STYLES[item.comboTone];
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
                              "absolute left-0 top-0 -translate-x-1/2 text-center tracking-[0.02em]",
                              FLOATING_SCORE_TRANSITION_CLASS,
                              scoreStageClass,
                            ].join(" ")}
                            style={{
                              left: item.x,
                              top: item.y,
                            }}
                          >
                            <div
                              className={[
                                "text-[1.55rem] leading-none",
                                item.tone === "good"
                                  ? "text-[#ffe3a8]"
                                  : "text-[#ff5f57]",
                              ].join(" ")}
                              style={{
                                textShadow:
                                  item.tone === "good"
                                    ? "-2px 0 0 rgba(115, 58, 18, 0.9), 0 2px 0 rgba(115, 58, 18, 0.9), 0 8px 18px rgba(59, 27, 8, 0.3)"
                                    : "-2px 0 0 rgba(146, 24, 24, 0.94), 0 2px 0 rgba(146, 24, 24, 0.94), 0 8px 18px rgba(88, 16, 16, 0.34)",
                              }}
                            >
                              {item.value > 0 ? `+${item.value}` : item.value}
                            </div>
                          </div>

                          {item.combo > 0 ? (
                            <div
                              className={[
                                "absolute left-0 top-0 whitespace-nowrap",
                                COMBO_TRANSITION_CLASS,
                                comboStageClass,
                              ].join(" ")}
                              style={{
                                left: item.x + 34,
                                top: item.y - 10,
                              }}
                            >
                              <div
                                className={[
                                  "text-[0.72rem] uppercase tracking-[0.24em]",
                                  comboToneStyle.labelClass,
                                ].join(" ")}
                                style={{
                                  textShadow: comboToneStyle.labelShadow,
                                }}
                              >
                                Combo
                              </div>
                              <div
                                className={[
                                  "mt-0.5 text-[1.8rem] leading-none",
                                  comboToneStyle.valueClass,
                                ].join(" ")}
                                style={{
                                  textShadow: comboToneStyle.valueShadow,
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

                  <PhaseOverlay
                    overlay={game.overlay}
                    anchorX={playAreaCenterX}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <HammerCursor containerRef={playAreaRef} />
    </div>
  );
}

export function createEndMinigamePayload(
  result: GameResult,
): EndMinigameMessage {
  return {
    type: "END_MINIGAME" as const,
    payload: {
      score: result.score,
    },
  };
}

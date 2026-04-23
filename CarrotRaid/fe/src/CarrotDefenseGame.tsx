import { useCallback, useEffect, useRef, useState } from "react";

import { GameHUD } from "./components/GameHUD";
import { HammerCursor } from "./components/HammerCursor";
import { Phase1HoleGrid } from "./components/Phase1HoleGrid";
import { Phase2SpawnLayer } from "./components/Phase2SpawnLayer";
import { PhaseOverlay } from "./components/PhaseOverlay";
import { RankingBoard } from "./components/RankingBoard";
import { GAME_ASSETS } from "./config/gameAssets";
import { GAME_TITLE, PHASE2_CONFIG, SCORE_RULES } from "./config/gameConfig";
import { useCarrotDefenseGame } from "./hooks/useCarrotDefenseGame";
import { useMinigameRanking } from "./hooks/useMinigameRanking";
import { useMinigameSocketBridge } from "./hooks/useMinigameSocketBridge";
import { resolvePhase1EntitySize } from "./utils/phase1Layout";
import { resolvePhase2GridEntitySize } from "./utils/phase2Layout";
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

const INFO_COMBO_GUIDE = "3콤보 +2점 5콤보 +4점 7콤보 이상 +6점";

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

export function CarrotDefenseGame({
  onFinish,
  className,
  seed,
  socket,
  nickname = "Me",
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
  const phase2EntitySize = resolvePhase2GridEntitySize(
    phase2SpawnAreaSize,
    PHASE2_CONFIG.rows,
    PHASE2_CONFIG.columns,
  );
  const transport = useMinigameSocketBridge({
    socket: socket ?? null,
  });
  const game = useCarrotDefenseGame({
    playAreaSize: phase2SpawnAreaSize,
    onFinish: handleGameFinish,
    seed,
  });
  const {
    ranking,
    handleSocketMessage,
    flushScoreUpdate,
  } = useMinigameRanking({
    currentScore: game.score,
    combo: game.combo,
    nickname,
    transport,
  });
  const showInfoHint = true;
  const animateInfoHint = game.phase === "ready";

  useEffect(() => {
    if (!transport) {
      return;
    }

    return transport.bindRankingListener(handleSocketMessage);
  }, [handleSocketMessage, transport]);

  function handleGameFinish(result: GameResult) {
    flushScoreUpdate();
    transport?.send(createEndMinigamePayload(result));
    onFinish?.(result);
  }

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
        const displayScore = hitResult.isGolden
          ? SCORE_RULES.goldenRabbitBase
          : type === "rabbit"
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
        const displayScore = hitResult.isGolden
          ? SCORE_RULES.goldenRabbitBase
          : type === "rabbit"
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
        >
          <picture className="pointer-events-none absolute inset-0 z-0">
            <source
              srcSet={GAME_ASSETS.backgroundWebp}
              type="image/webp"
            />
            <img
              src={GAME_ASSETS.background}
              alt=""
              className="h-full w-full object-cover"
              draggable={false}
            />
          </picture>
          <div className="pointer-events-none absolute inset-0 z-0 bg-[linear-gradient(rgba(66,39,16,0.14),rgba(66,39,16,0.08))]" />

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
              <RankingBoard ranking={ranking} />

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
                        entitySize={phase2EntitySize}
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

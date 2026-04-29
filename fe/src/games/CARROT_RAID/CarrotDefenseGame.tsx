import { useCallback, useEffect, useRef, useState } from "react";

import {
  FLOATING_SCORE_EVENT,
  FloatingEffects,
  type FloatingScoreEventDetail,
} from "./components/FloatingEffects";
import { GameHUD } from "./components/GameHUD";
import { HAMMER_HIT_EVENT, HammerCursor } from "./components/HammerCursor";
import { Phase1HoleGrid } from "./components/Phase1HoleGrid";
import { Phase2SpawnLayer } from "./components/Phase2SpawnLayer";
import { PhaseOverlay } from "./components/PhaseOverlay";
import { RankingBoard } from "./components/RankingBoard";
import { GAME_ASSETS } from "./config/gameAssets";
import { GAME_TITLE, PHASE2_CONFIG, SCORE_RULES } from "./config/gameConfig";
import { useCarrotDefenseGame } from "./hooks/useCarrotDefenseGame";
import { useMinigameRanking } from "./hooks/useMinigameRanking";
import { resolvePhase1EntitySize } from "./utils/phase1Layout";
import { resolvePhase2GridEntitySize } from "./utils/phase2Layout";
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

const GAME_TITLE_OUTLINE = "rgba(88,54,32,0.82)";

export function CarrotDefenseGame({
  onFinish,
  className,
  seed,
  nickname = "Me",
  matchInfo,
  liveRanking,
  finalRanking,
  sendScore,
  sendEnd,
}: CarrotDefenseGameProps) {
  const playAreaRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [playAreaSize, setPlayAreaSize] = useState<Size>(DEFAULT_SIZE);
  const [playAreaCenterX, setPlayAreaCenterX] = useState<number | null>(null);

  const [showFinalResult, setShowFinalResult] = useState(false);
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
  const game = useCarrotDefenseGame({
    playAreaSize: phase2SpawnAreaSize,
    onFinish: handleGameFinish,
    seed,
    matchInfo,
    waitForMatch: true,
  });
  const { ranking } = useMinigameRanking({
    currentScore: game.score,
    nickname,
    liveRanking,
    finalRanking,
  });
  const showInfoHint = true;
  const animateInfoHint = game.phase === "ready";

  useEffect(() => {
    if (game.phase !== "phase1" && game.phase !== "phase2") {
      return;
    }
    sendScore({
      score: game.score,
      combo: game.combo,
      sentAt: new Date().toISOString(),
    });
  }, [game.phase, game.score, game.combo, sendScore]);

  function handleGameFinish(result: GameResult) {
    sendEnd({ score: result.score });
    onFinish?.(result);
  }

  useEffect(() => {
    if (game.phase !== "finished") return;
    const timer = window.setTimeout(() => setShowFinalResult(true), 1000);
    return () => window.clearTimeout(timer);
  }, [game.phase]);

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

      const playRect = playArea.getBoundingClientRect();
      const rootRect = rootRef.current?.getBoundingClientRect();
      const rootLeft = rootRect?.left ?? 0;
      setPlayAreaCenterX(playRect.left - rootLeft + playRect.width / 2);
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

  function dispatchFloatingScore(
    type: CharacterType,
    point: Point,
    combo: number,
    scoreDelta: number,
    isGolden: boolean,
  ) {
    window.dispatchEvent(
      new CustomEvent<FloatingScoreEventDetail>(FLOATING_SCORE_EVENT, {
        detail: { type, point, combo, scoreDelta, isGolden },
      }),
    );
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

        dispatchFloatingScore(
          type,
          point,
          hitResult.nextCombo,
          displayScore,
          hitResult.isGolden,
        );
        window.dispatchEvent(new Event(HAMMER_HIT_EVENT));
      }
    };
  }, [game, game.hitPhase1Entity]);

  useEffect(() => {
    phase2HitHandlerRef.current = (entityId, point, type) => {
      const hitResult = game.hitPhase2Entity(entityId);
      if (hitResult) {
        const displayScore = hitResult.isGolden
          ? SCORE_RULES.goldenRabbitBase
          : type === "rabbit"
            ? SCORE_RULES.phase2.rabbitBase
            : SCORE_RULES.phase2.foxPenalty;

        dispatchFloatingScore(
          type,
          point,
          hitResult.nextCombo,
          displayScore,
          hitResult.isGolden,
        );
        window.dispatchEvent(new Event(HAMMER_HIT_EVENT));
      }
    };
  }, [game, game.hitPhase2Entity]);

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
      ref={rootRef}
      className={[
        // 공통 셸이 만든 16:9 박스 안에 정확히 fit. h-full만으론 자식 content가 더 커지면
        // div가 늘어나 PhaseOverlay top-1/2이 박스 밖으로 떨어지므로 absolute inset-0으로 height 고정.
        "absolute inset-0 p-4 text-[#1c1208] md:p-6",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <section className="mx-auto grid w-full max-w-330 gap-4">
        <div className="relative flex aspect-video flex-col gap-4 overflow-hidden rounded-4xl border border-white/25 p-4 shadow-[0_20px_46px_rgba(56,28,8,0.14)] md:p-5 max-[860px]:min-h-screen max-[860px]:aspect-auto">
          <picture className="pointer-events-none absolute inset-0 z-0">
            <source srcSet={GAME_ASSETS.backgroundWebp} type="image/webp" />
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
                  className="m-0 text-[clamp(2.5rem,4.6cqw,4.8rem)] leading-[0.9] tracking-[-0.03em] text-[#fff7df]"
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

                      <div className="pointer-events-none absolute left-full -top-2.5 z-40 ml-3 w-[min(92cqw,440px)] translate-x-2 rounded-[20px] border border-[#ffe6bc]/55 bg-[linear-gradient(180deg,rgba(73,42,18,0.97),rgba(47,26,10,0.95))] p-3 text-left text-[#fff3d2] opacity-0 shadow-[0_14px_28px_rgba(34,18,6,0.24)] transition-all duration-200 group-hover:pointer-events-auto group-hover:translate-x-0 group-hover:opacity-100 max-[860px]:left-1/2 max-[860px]:top-full max-[860px]:w-[min(92cqw,300px)] max-[860px]:ml-0 max-[860px]:mt-3 max-[860px]:-translate-x-1/2 max-[860px]:translate-y-2 max-[860px]:p-3 max-[860px]:group-hover:translate-y-0">
                        <div className="mt-2 grid grid-cols-2 gap-2 max-[860px]:grid-cols-1">
                          {INFO_SCORE_GUIDE.map((section) => (
                            <div
                              key={section.id}
                              className="rounded-[15px] border border-white/10 bg-white/6 px-2.5 pt-2 pb-1.5"
                            >
                              <strong className="block text-[0.78rem] leading-none text-[#fff7df]">
                                {section.title}
                              </strong>
                              <div className="mt-2 grid grid-cols-2">
                                <div className="px-0 py-0.5 text-center">
                                  <img
                                    src={GAME_ASSETS.characters.rabbit.score}
                                    alt="rabbit"
                                    className="mx-auto h-14 w-14 object-contain drop-shadow-[0_12px_14px_rgba(86,49,12,0.22)]"
                                    draggable={false}
                                  />
                                  <strong className="mt-0.5 block text-[0.82rem] tracking-[-0.01em] text-[#ffe7a8]">
                                    {formatPointLabel(section.rabbitScore)}
                                  </strong>
                                </div>

                                <div className="px-0 py-0.5 text-center">
                                  <img
                                    src={GAME_ASSETS.characters.fox.score}
                                    alt="fox"
                                    className="mx-auto h-14 w-14 object-contain drop-shadow-[0_12px_14px_rgba(86,22,44,0.24)]"
                                    draggable={false}
                                  />
                                  <strong className="mt-0.5 block text-[0.82rem] tracking-[-0.01em] text-[#ffd0db]">
                                    {formatPointLabel(section.foxScore)}
                                  </strong>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="mt-2 flex items-center gap-2.5 rounded-[15px] border border-[#ffd86a]/50 bg-[linear-gradient(90deg,rgba(255,210,80,0.18),rgba(255,170,40,0.12))] px-2.5 py-1.5">
                          <img
                            src={GAME_ASSETS.characters.rabbit.score}
                            alt="golden rabbit"
                            className="h-10 w-10 object-contain"
                            style={{
                              filter:
                                "sepia(1) saturate(8) hue-rotate(8deg) brightness(1.32) drop-shadow(0 0 12px rgba(255, 232, 72, 0.9))",
                            }}
                            draggable={false}
                          />
                          <div className="flex-1 leading-tight">
                            <strong className="block text-[0.82rem] text-[#fff2a0]">
                              황금 토끼
                            </strong>
                            <span className="mt-0.5 block text-[0.68rem] text-[#f8e5ba]">
                              찰나에 등장! 역전을 노리세요!
                            </span>
                          </div>
                          <strong className="text-[0.95rem] tracking-[-0.01em] text-[#ffe066]">
                            {formatPointLabel(SCORE_RULES.goldenRabbitBase)}
                          </strong>
                        </div>

                        <p className="mt-2 rounded-[14px] border border-[#ffe6bc]/20 bg-black/10 px-3 py-2 text-[0.7rem] leading-[1.4] text-[#f8e5ba]">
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
                          className="absolute -left-1.25 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rotate-45 border-b border-l border-[#ffe8bb]/42 bg-[rgba(73,42,18,0.9)]"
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

          <div className="relative z-2 grid min-h-0 flex-1 grid-cols-[210px_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-3.5 max-[1100px]:grid-cols-[190px_minmax(0,1fr)] max-[860px]:grid-cols-1">
            <aside className="min-h-0 h-full max-[860px]:order-2">
              <RankingBoard ranking={ranking} />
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
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <FloatingEffects />

      {!showFinalResult && (
        <PhaseOverlay overlay={game.overlay} anchorX={playAreaCenterX} />
      )}
      <HammerCursor containerRef={playAreaRef} />

      {showFinalResult && (
        <FinalResultCard ranking={ranking} myScore={game.score} />
      )}
    </div>
  );
}

function FinalResultCard({
  ranking,
  myScore,
}: {
  ranking: ReturnType<typeof useMinigameRanking>["ranking"];
  myScore: number;
}) {
  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center px-6 bg-black/45 backdrop-blur-md"
      aria-live="polite"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-4xl border border-[#fff2d4]/45 bg-[linear-gradient(180deg,rgba(73,42,18,0.97),rgba(47,26,10,0.95))] px-7 py-6 text-center text-[#fff4cf] shadow-[0_24px_54px_rgba(52,29,9,0.35)]">
        <div className="absolute top-3 left-3">
          <CountdownRing durationSec={7} />
        </div>
        <p className="text-[0.9rem] tracking-[0.22em] text-[#ffd87c]">
          최종 순위
        </p>
        <div className="mt-3 flex items-baseline justify-center gap-2">
          <span className="text-[0.92rem] text-[#ffeecf]/80">내 등수</span>
          <strong className="text-[2.6rem] leading-none text-[#ffd87c]">
            #{ranking.myEntry?.rank ?? "-"}
          </strong>
        </div>
        <div className="mt-4">
          <RankingBoard ranking={ranking} />
        </div>
      </div>
    </div>
  );
}

function CountdownRing({ durationSec }: { durationSec: number }) {
  const size = 55;
  const center = size / 2;
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setOffset(circumference));
    return () => window.cancelAnimationFrame(id);
  }, [circumference]);

  return (
    <div className="relative flex items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="transparent"
          stroke="rgba(255,255,255,0.15)"
          strokeWidth={4}
        />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="transparent"
          stroke="rgb(255, 216, 124)"
          strokeWidth={4}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{
            transition: `stroke-dashoffset ${durationSec}s linear`,
          }}
        />
      </svg>
      <span className="absolute text-[0.55rem] tracking-[0.08em] text-[#ffd87c]">
        대기
      </span>
    </div>
  );
}

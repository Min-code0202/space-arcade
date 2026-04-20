import { useEffect, useRef, useState } from "react";

import { GameHUD } from "./components/GameHUD";
import { HammerCursor } from "./components/HammerCursor";
import { Phase1HoleGrid } from "./components/Phase1HoleGrid";
import { Phase2SpawnLayer } from "./components/Phase2SpawnLayer";
import { PhaseOverlay } from "./components/PhaseOverlay";
import { GAME_ASSETS } from "./config/gameAssets";
import { GAME_TITLE } from "./config/gameConfig";
import { useCarrotDefenseGame } from "./hooks/useCarrotDefenseGame";
import { useHammerCursor } from "./hooks/useHammerCursor";
import type { CarrotDefenseGameProps, GameResult, Size } from "./types/game";

const DEFAULT_SIZE: Size = {
  width: 0,
  height: 0,
};

const RANKING_PREVIEW = [
  { id: "rank-1", name: "Carrot King", score: 1820 },
  { id: "rank-2", name: "Hammer Dash", score: 1560 },
  { id: "rank-3", name: "Rabbit Rush", score: 1410 },
  { id: "rank-4", name: "Field Guard", score: 1280 },
  { id: "rank-5", name: "Quick Tap", score: 1140 },
] as const;

const playgroundOverlay =
  "radial-gradient(circle at top left, rgba(255, 255, 255, 0.18), transparent 30%), linear-gradient(180deg, rgba(0, 0, 0, 0.06), rgba(0, 0, 0, 0.18))";

function buildPreviewRanking(currentScore: number) {
  return [...RANKING_PREVIEW, { id: "me", name: "Me", score: currentScore }]
    .sort((left, right) => right.score - left.score)
    .map((entry, index) => ({
      ...entry,
      rank: index + 1,
      isCurrentUser: entry.id === "me",
    }));
}

export function CarrotDefenseGame({
  onFinish,
  className,
}: CarrotDefenseGameProps) {
  const playAreaRef = useRef<HTMLDivElement | null>(null);
  const [playAreaSize, setPlayAreaSize] = useState<Size>(DEFAULT_SIZE);
  const hammerCursor = useHammerCursor(playAreaRef);
  const game = useCarrotDefenseGame({
    playAreaSize,
    onFinish,
  });
  const ranking = buildPreviewRanking(game.score);
  const myRanking = ranking.find((entry) => entry.isCurrentUser);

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
          className="relative flex aspect-[16/9] flex-col gap-[18px] overflow-hidden rounded-[32px] border border-white/30 p-4 shadow-[0_42px_110px_rgba(56,28,8,0.22)] md:p-[22px] max-[860px]:min-h-screen max-[860px]:aspect-auto"
          style={{
            backgroundImage: `linear-gradient(rgba(66, 39, 16, 0.14), rgba(66, 39, 16, 0.08)), url(${GAME_ASSETS.background})`,
            backgroundPosition: "center",
            backgroundSize: "cover",
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ backgroundImage: playgroundOverlay }}
          />

          <div className="relative z-[2] flex items-start justify-between gap-6 rounded-[28px] border-2 border-[#97591f]/20 bg-[linear-gradient(135deg,rgba(255,248,223,0.9),rgba(255,225,180,0.78))] px-5 py-[18px] shadow-[0_16px_38px_rgba(67,35,16,0.16),inset_0_2px_0_rgba(255,255,255,0.46)] max-[1100px]:flex-col max-[860px]:grid">
            <div>
              <p className="mb-2 text-[0.74rem] uppercase tracking-[0.16em] text-[#9b5b21]">
                Arcade Defense
              </p>
              <h1 className="m-0 text-[clamp(2rem,3vw,3.3rem)] leading-[0.95]">
                {GAME_TITLE}
              </h1>
              <p className="mt-[10px] max-w-[560px] text-[#6c503b]">
                Smash rabbits as they pop out of the holes and stay away from
                foxes to keep the carrot field safe.
              </p>
            </div>
            <div className="grid min-w-[250px] gap-[10px] rounded-[22px] border-2 border-[#7e5229]/15 bg-white/60 px-[18px] py-4 text-[0.9rem] font-bold text-[#704620] max-[860px]:min-w-0">
              <span>Rabbit hit: +10</span>
              <span>Fox hit: -15</span>
            </div>
          </div>

          <div className="relative z-[2] grid min-h-0 flex-1 grid-cols-[220px_minmax(0,1fr)] gap-[18px] max-[1100px]:grid-cols-[200px_minmax(0,1fr)] max-[860px]:grid-cols-1">
            <aside className="min-h-0 max-[860px]:order-2">
              <div className="flex h-full flex-col gap-[14px] rounded-[28px] border-2 border-[#ffe6ba]/15 bg-[linear-gradient(180deg,rgba(120,72,23,0.88),rgba(76,45,14,0.9))] px-4 pb-[18px] pt-4 text-[#fff4cf] shadow-[0_16px_36px_rgba(59,31,10,0.18),inset_0_2px_0_rgba(255,255,255,0.14)]">
                <p className="m-0 text-[0.72rem] tracking-[0.14em] text-[#ffd87c]/85">
                  LIVE RANKING
                </p>
                <div className="flex items-end justify-between gap-[10px] rounded-[20px] border border-[#ffebc4]/15 bg-white/10 px-[14px] py-3">
                  <span className="text-[0.82rem] text-[#ffeecf]/80">
                    Current Rank
                  </span>
                  <strong
                    className="text-[1.6rem] text-[#fff9d9]"
                    style={{
                      textShadow:
                        "-2px 0 0 rgba(106,60,20,0.9), 0 2px 0 rgba(106,60,20,0.9)",
                    }}
                  >
                    #{myRanking?.rank ?? "-"}
                  </strong>
                </div>

                <ol className="m-0 grid list-none gap-2 p-0">
                  {ranking.slice(0, 6).map((entry) => (
                    <li
                      key={entry.id}
                      className={[
                        "grid grid-cols-[30px_minmax(0,1fr)_auto] items-center gap-[10px] rounded-2xl px-3 py-[10px]",
                        entry.isCurrentUser
                          ? "bg-[linear-gradient(180deg,rgba(255,196,94,0.9),rgba(255,143,76,0.92))] text-[#5e2f0e]"
                          : "bg-white/10 text-[#fff4cf]",
                      ].join(" ")}
                    >
                      <span
                        className={[
                          "inline-grid h-7 w-7 place-items-center rounded-full text-[0.8rem]",
                          entry.isCurrentUser ? "bg-[#fff8df]/60" : "bg-white/15",
                        ].join(" ")}
                      >
                        {entry.rank}
                      </span>
                      <span className="min-w-0 truncate">{entry.name}</span>
                      <strong className="text-[0.92rem]">{entry.score}</strong>
                    </li>
                  ))}
                </ol>

                <p className="mt-auto mb-0 text-[0.72rem] leading-[1.4] text-[#ffedcc]/75">
                  This panel is ready for live server ranking later, so players
                  can compare their score and position in real time.
                </p>
              </div>
            </aside>

            <div className="grid items-center max-[860px]:order-1">
              <div className="ml-auto w-full max-w-[820px] max-[860px]:ml-0 max-[860px]:max-w-none">
                <div
                  ref={playAreaRef}
                  className="relative aspect-[16/9] w-full overflow-hidden rounded-[30px] border-2 border-white/25 bg-[rgba(82,47,18,0.1)] shadow-[0_24px_46px_rgba(55,28,9,0.18),inset_0_2px_0_rgba(255,255,255,0.18)]"
                  style={{
                    backgroundImage:
                      "linear-gradient(180deg, rgba(255,255,255,0.08), rgba(255,255,255,0))",
                  }}
                >
                  <GameHUD
                    phase={game.phase}
                    phaseLabel={game.phaseLabel}
                    timeRemainingMs={game.timeRemainingMs}
                    score={game.score}
                    combo={game.combo}
                  />

                  <div className="pointer-events-none absolute bottom-[14px] right-6 z-[1] w-[min(17vw,184px)] opacity-95">
                    <img
                      src={GAME_ASSETS.basket}
                      alt=""
                      className="block w-full select-none"
                      draggable={false}
                    />
                  </div>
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

                  <div className="absolute inset-0 px-6 pb-6 pt-[98px] max-[860px]:px-[14px] max-[860px]:pb-[18px] max-[860px]:pt-[102px]">
                    {game.phase !== "phase2" ? (
                      <Phase1HoleGrid
                        slots={game.phase1Slots}
                        onEntityHit={game.hitPhase1Entity}
                      />
                    ) : null}

                    {game.phase === "phase2" ? (
                      <Phase2SpawnLayer
                        entities={game.phase2Entities}
                        onEntityHit={game.hitPhase2Entity}
                      />
                    ) : null}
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

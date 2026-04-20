import { useEffect, useRef, useState } from "react";

import type { GameResult, Size } from "./types/game";
import type { CarrotDefenseGameProps } from "./types/game";
import { GAME_ASSETS } from "./config/gameAssets";
import { GAME_TITLE } from "./config/gameConfig";
import { GameHUD } from "./components/GameHUD";
import { HammerCursor } from "./components/HammerCursor";
import { Phase1HoleGrid } from "./components/Phase1HoleGrid";
import { Phase2SpawnLayer } from "./components/Phase2SpawnLayer";
import { PhaseOverlay } from "./components/PhaseOverlay";
import { useCarrotDefenseGame } from "./hooks/useCarrotDefenseGame";
import { useHammerCursor } from "./hooks/useHammerCursor";
import "./CarrotDefenseGame.css";

const DEFAULT_SIZE: Size = {
  width: 0,
  height: 0,
};

const RANKING_PREVIEW = [
  { id: "rank-1", name: "당근수호왕", score: 1820 },
  { id: "rank-2", name: "말랑토끼", score: 1560 },
  { id: "rank-3", name: "폭주해머", score: 1410 },
  { id: "rank-4", name: "여우탐지기", score: 1280 },
  { id: "rank-5", name: "밭지킴이", score: 1140 },
] as const;

function buildPreviewRanking(currentScore: number) {
  return [...RANKING_PREVIEW, { id: "me", name: "나", score: currentScore }]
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
      className={["carrot-defense-game", className].filter(Boolean).join(" ")}
    >
      <section className="carrot-defense-game__frame">
        <div
          className="carrot-defense-game__playground"
          style={{
            backgroundImage: `linear-gradient(rgba(66, 39, 16, 0.14), rgba(66, 39, 16, 0.08)), url(${GAME_ASSETS.background})`,
          }}
        >
          <div className="carrot-defense-game__intro">
            <div>
              <h1>{GAME_TITLE}</h1>
              <p className="carrot-defense-game__summary">
                당근을 훔치는 토끼를 잡고, 우리를 도와줄 여우는 잡지 마세요!
              </p>
            </div>
            <div className="carrot-defense-game__rulebox">
              <span>토끼 잡기: +10</span>
              <span>여우 잡기: -15</span>
            </div>
          </div>

          <div className="carrot-defense-game__layout">
            <aside className="carrot-defense-game__leaderboard">
              <div className="carrot-defense-game__leaderboard-card">
                <p className="carrot-defense-game__leaderboard-eyebrow">
                  실시간 랭킹
                </p>
                <div className="carrot-defense-game__leaderboard-rank">
                  <span>현재 내 순위</span>
                  <strong>#{myRanking?.rank ?? "-"}</strong>
                </div>
                <ol className="carrot-defense-game__leaderboard-list">
                  {ranking.slice(0, 6).map((entry) => (
                    <li
                      key={entry.id}
                      className={[
                        "carrot-defense-game__leaderboard-item",
                        entry.isCurrentUser
                          ? "carrot-defense-game__leaderboard-item--me"
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <span className="carrot-defense-game__leaderboard-position">
                        {entry.rank}
                      </span>
                      <span className="carrot-defense-game__leaderboard-name">
                        {entry.name}
                      </span>
                      <strong className="carrot-defense-game__leaderboard-score">
                        {entry.score}
                      </strong>
                    </li>
                  ))}
                </ol>
              </div>
            </aside>

            <div className="carrot-defense-game__board-stage">
              <div className="carrot-defense-game__board-frame">
                <div ref={playAreaRef} className="carrot-defense-game__board">
                  <GameHUD
                    phase={game.phase}
                    phaseLabel={game.phaseLabel}
                    timeRemainingMs={game.timeRemainingMs}
                    score={game.score}
                    combo={game.combo}
                  />

                  <div className="carrot-defense-game__decor carrot-defense-game__decor--basket">
                    <img src={GAME_ASSETS.basket} alt="" />
                  </div>
                  <div className="carrot-defense-game__decor carrot-defense-game__decor--carrot-left">
                    <img src={GAME_ASSETS.carrot} alt="" />
                  </div>
                  <div className="carrot-defense-game__decor carrot-defense-game__decor--carrot-right">
                    <img src={GAME_ASSETS.carrot} alt="" />
                  </div>

                  <div className="carrot-defense-game__surface">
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

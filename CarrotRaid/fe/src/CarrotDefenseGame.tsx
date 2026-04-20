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
        <div className="carrot-defense-game__intro">
          <div>
            <p className="carrot-defense-game__eyebrow">Mini Game Module</p>
            <h1>{GAME_TITLE}</h1>
            <p className="carrot-defense-game__summary">
              뿅망치로 토끼를 클릭해 당근을 지키고, 여우는 피하세요.
            </p>
          </div>
          <div className="carrot-defense-game__rulebox">
            <span>토끼 잡기: +10</span>
            <span>여우 잡기: -15</span>
          </div>
        </div>

        <div
          ref={playAreaRef}
          className="carrot-defense-game__playground"
          style={{
            backgroundImage: `linear-gradient(rgba(66, 39, 16, 0.14), rgba(66, 39, 16, 0.08)), url(${GAME_ASSETS.background})`,
          }}
        >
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

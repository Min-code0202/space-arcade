import { memo } from "react";

import { GAME_ASSETS } from "../config/gameAssets";
import type { CharacterType, SpawnState } from "../types/game";

const GOLDEN_FILTER =
  "sepia(1) saturate(8) hue-rotate(8deg) brightness(1.32) drop-shadow(0 0 18px rgba(255, 232, 72, 0.95)) drop-shadow(0 6px 12px rgba(180, 140, 0, 0.3))";
const GOLDEN_HIT_FILTER =
  "sepia(1) saturate(8) hue-rotate(8deg) brightness(1.4) drop-shadow(0 0 28px rgba(255, 244, 140, 0.98))";

function CharacterSpriteComponent({
  type,
  state,
  size = 110,
  isGolden = false,
}: {
  type: CharacterType;
  state: SpawnState;
  size?: number;
  isGolden?: boolean;
}) {
  const sprite =
    state === "hit"
      ? GAME_ASSETS.characters[type].hit
      : GAME_ASSETS.characters[type].normal;

  const filter = isGolden
    ? state === "hit"
      ? GOLDEN_HIT_FILTER
      : GOLDEN_FILTER
    : state === "hit"
      ? "drop-shadow(0 0 20px rgba(255, 238, 166, 0.75))"
      : "drop-shadow(0 10px 16px rgba(0, 0, 0, 0.18))";

  return (
    <img
      className={[
        "pointer-events-none block select-none",
        isGolden ? "animate-[goldenPulse_520ms_ease-in-out_infinite]" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      src={sprite}
      alt={type}
      draggable={false}
      style={{
        width: size,
        height: size,
        filter,
        transformOrigin: "center bottom",
      }}
    />
  );
}

export const CharacterSprite = memo(
  CharacterSpriteComponent,
  (prevProps, nextProps) =>
    prevProps.type === nextProps.type &&
    prevProps.state === nextProps.state &&
    prevProps.size === nextProps.size &&
    prevProps.isGolden === nextProps.isGolden,
);

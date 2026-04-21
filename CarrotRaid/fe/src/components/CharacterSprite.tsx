import { memo } from "react";

import { GAME_ASSETS } from "../config/gameAssets";
import type { CharacterType, SpawnState } from "../types/game";

function CharacterSpriteComponent({
  type,
  state,
  size = 110,
}: {
  type: CharacterType;
  state: SpawnState;
  size?: number;
}) {
  const sprite =
    state === "hit"
      ? GAME_ASSETS.characters[type].hit
      : GAME_ASSETS.characters[type].normal;

  return (
    <img
      className="pointer-events-none block select-none"
      src={sprite}
      alt={type}
      draggable={false}
      style={{
        width: size,
        height: size,
        filter:
          state === "hit"
            ? "drop-shadow(0 0 20px rgba(255, 238, 166, 0.75))"
            : "drop-shadow(0 10px 16px rgba(0, 0, 0, 0.18))",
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
    prevProps.size === nextProps.size,
);

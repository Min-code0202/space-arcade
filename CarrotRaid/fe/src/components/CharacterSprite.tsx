import { GAME_ASSETS } from "../config/gameAssets";
import type { CharacterType, SpawnState } from "../types/game";

export function CharacterSprite({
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
      className={`character-sprite character-sprite--${type} character-sprite--${state}`}
      src={sprite}
      alt={type}
      draggable={false}
      style={{
        width: size,
        height: size,
      }}
    />
  );
}

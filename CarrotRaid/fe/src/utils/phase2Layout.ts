import type { Size } from "../types/game";
import { getScaledSize } from "./playfieldScale";

const PHASE2_HOLE_SIZE_RATIO = 154 / 132;
const PHASE2_BUTTON_HEIGHT_RATIO = 120 / 132;
const PHASE2_BUTTON_BOTTOM_RATIO = 22 / 132;
const PHASE2_SPRITE_OFFSET_RATIO = 10 / 132;
const PHASE2_SPAWNING_CLIP_RATIO = 42 / 132;
const PHASE2_VISIBLE_CLIP_RATIO = 40 / 132;
const PHASE2_BASE_ENTITY_SIZE = 132;
const PHASE2_MIN_ENTITY_SIZE = 84;

export function resolvePhase2EntitySize(playfieldSize: Size) {
  return getScaledSize(
    PHASE2_BASE_ENTITY_SIZE,
    playfieldSize,
    PHASE2_MIN_ENTITY_SIZE,
  );
}

export function getPhase2HoleSize(entitySize: number) {
  return Math.round(entitySize * PHASE2_HOLE_SIZE_RATIO);
}

export function getPhase2ButtonHeight(entitySize: number) {
  return Math.round(entitySize * PHASE2_BUTTON_HEIGHT_RATIO);
}

export function getPhase2ButtonBottom(entitySize: number) {
  return Math.round(entitySize * PHASE2_BUTTON_BOTTOM_RATIO);
}

export function getPhase2SpriteOffset(entitySize: number) {
  return Math.round(entitySize * PHASE2_SPRITE_OFFSET_RATIO);
}

export function getPhase2ClipInsetBottom(
  entitySize: number,
  state: "spawning" | "visible" | "hit" | "despawning",
) {
  const ratio =
    state === "spawning" ? PHASE2_SPAWNING_CLIP_RATIO : PHASE2_VISIBLE_CLIP_RATIO;

  return Math.round(entitySize * ratio);
}

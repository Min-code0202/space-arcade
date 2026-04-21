import type { Size } from "../types/game";
import { getScaledSize } from "./playfieldScale";

const PHASE1_BASE_ENTITY_SIZE = 132;
const PHASE1_HOLE_SIZE_RATIO = 178 / 132;
const PHASE1_BUTTON_WIDTH_RATIO = 142 / 132;
const PHASE1_BUTTON_HEIGHT_RATIO = 128 / 132;
const PHASE1_BUTTON_BOTTOM_RATIO = 20 / 132;
const PHASE1_SPRITE_OFFSET_RATIO = 10 / 132;
const PHASE1_SLOT_MIN_HEIGHT_RATIO = 128 / 132;
const PHASE1_GRID_GAP_X_RATIO = 10 / 132;
const PHASE1_GRID_GAP_Y_RATIO = 12 / 132;
const PHASE1_SPAWNING_CLIP_RATIO = 42 / 132;
const PHASE1_VISIBLE_CLIP_RATIO = 40 / 132;
const PHASE1_FOX_HIT_CLIP_RATIO = 44 / 132;
const PHASE1_MIN_ENTITY_SIZE = 84;

export function resolvePhase1EntitySize(playfieldSize: Size) {
  return getScaledSize(
    PHASE1_BASE_ENTITY_SIZE,
    playfieldSize,
    PHASE1_MIN_ENTITY_SIZE,
  );
}

export function getPhase1HoleSize(entitySize: number) {
  return Math.round(entitySize * PHASE1_HOLE_SIZE_RATIO);
}

export function getPhase1ButtonWidth(entitySize: number) {
  return Math.round(entitySize * PHASE1_BUTTON_WIDTH_RATIO);
}

export function getPhase1ButtonHeight(entitySize: number) {
  return Math.round(entitySize * PHASE1_BUTTON_HEIGHT_RATIO);
}

export function getPhase1ButtonBottom(entitySize: number) {
  return Math.round(entitySize * PHASE1_BUTTON_BOTTOM_RATIO);
}

export function getPhase1SpriteOffset(entitySize: number) {
  return Math.round(entitySize * PHASE1_SPRITE_OFFSET_RATIO);
}

export function getPhase1SlotMinHeight(entitySize: number) {
  return Math.round(entitySize * PHASE1_SLOT_MIN_HEIGHT_RATIO);
}

export function getPhase1GridGapX(entitySize: number) {
  return Math.max(6, Math.round(entitySize * PHASE1_GRID_GAP_X_RATIO));
}

export function getPhase1GridGapY(entitySize: number) {
  return Math.max(6, Math.round(entitySize * PHASE1_GRID_GAP_Y_RATIO));
}

export function getPhase1ClipInsetBottom(
  entitySize: number,
  state: "spawning" | "visible" | "hit" | "despawning",
  type: "rabbit" | "fox",
) {
  if (state === "hit" && type === "fox") {
    return Math.round(entitySize * PHASE1_FOX_HIT_CLIP_RATIO);
  }

  const ratio =
    state === "spawning"
      ? PHASE1_SPAWNING_CLIP_RATIO
      : PHASE1_VISIBLE_CLIP_RATIO;

  return Math.round(entitySize * ratio);
}

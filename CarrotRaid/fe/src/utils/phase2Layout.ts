import type { Size } from "../types/game";
import { getScaledSize } from "./playfieldScale";

const PHASE2_HOLE_SIZE_RATIO = 154 / 132;
const PHASE2_BUTTON_HEIGHT_RATIO = 120 / 132;
const PHASE2_BUTTON_BOTTOM_RATIO = 22 / 132;
const PHASE2_SPRITE_OFFSET_RATIO = 10 / 132;
const PHASE2_SPAWNING_CLIP_RATIO = 42 / 132;
const PHASE2_VISIBLE_CLIP_RATIO = 40 / 132;
const PHASE2_SLOT_MIN_HEIGHT_RATIO = 128 / 132;
const PHASE2_GRID_GAP_X_RATIO = 8 / 132;
const PHASE2_GRID_GAP_Y_RATIO = 10 / 132;
const PHASE2_BASE_ENTITY_SIZE = 150;
const PHASE2_MIN_ENTITY_SIZE = 72;

export function resolvePhase2EntitySize(playfieldSize: Size) {
  return getScaledSize(
    PHASE2_BASE_ENTITY_SIZE,
    playfieldSize,
    PHASE2_MIN_ENTITY_SIZE,
  );
}

export function resolvePhase2GridEntitySize(
  playfieldSize: Size,
  rows: number,
  columns: number,
) {
  const scaled = resolvePhase2EntitySize(playfieldSize);
  const cellWidth =
    columns > 0 ? playfieldSize.width / columns : playfieldSize.width;
  const cellHeight =
    rows > 0 ? playfieldSize.height / rows : playfieldSize.height;
  const widthLimit = Math.floor(cellWidth * 0.84);
  const heightLimit = Math.floor(cellHeight * 0.84);
  return Math.max(
    PHASE2_MIN_ENTITY_SIZE,
    Math.min(scaled, widthLimit, heightLimit),
  );
}

export function getPhase2SlotMinHeight(entitySize: number) {
  return Math.round(entitySize * PHASE2_SLOT_MIN_HEIGHT_RATIO);
}

export function getPhase2GridGapX(entitySize: number) {
  return Math.max(4, Math.round(entitySize * PHASE2_GRID_GAP_X_RATIO));
}

export function getPhase2GridGapY(entitySize: number) {
  return Math.max(4, Math.round(entitySize * PHASE2_GRID_GAP_Y_RATIO));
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

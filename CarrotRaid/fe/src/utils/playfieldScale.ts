import type { Size } from "../types/game";

const BASE_PLAYFIELD_SIZE = {
  width: 960,
  height: 540,
} as const;

export function getPlayfieldScale(size: Size) {
  if (size.width <= 0 || size.height <= 0) {
    return 1;
  }

  return Math.min(
    size.width / BASE_PLAYFIELD_SIZE.width,
    size.height / BASE_PLAYFIELD_SIZE.height,
    1,
  );
}

export function getScaledSize(
  baseSize: number,
  playfieldSize: Size,
  minSize = Math.round(baseSize * 0.68),
) {
  return Math.max(minSize, Math.round(baseSize * getPlayfieldScale(playfieldSize)));
}

import type { Point, Size, SpawnPadding } from '../types/game';

export function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function randomFloat(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

export function generateRandomPosition({
  area,
  padding,
  entitySize,
}: {
  area: Size;
  padding: SpawnPadding;
  entitySize: number;
}): Point | null {
  const half = entitySize / 2;
  const minX = padding.left + half;
  const maxX = area.width - padding.right - half;
  const minY = padding.top + half;
  const maxY = area.height - padding.bottom - half;

  if (minX >= maxX || minY >= maxY) {
    return null;
  }

  return {
    x: randomFloat(minX, maxX),
    y: randomFloat(minY, maxY),
  };
}

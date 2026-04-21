import type { Point, Size, SpawnPadding } from '../types/game';
import type { RandomSource } from './seededRandom';

export function randomInt(
  min: number,
  max: number,
  rng: RandomSource,
): number {
  return rng.nextInt(min, max);
}

export function randomFloat(
  min: number,
  max: number,
  rng: RandomSource,
): number {
  return rng.nextFloat(min, max);
}

export function generateRandomPosition({
  area,
  padding,
  entitySize,
  rng,
}: {
  area: Size;
  padding: SpawnPadding;
  entitySize: number;
  rng: RandomSource;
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
    x: randomFloat(minX, maxX, rng),
    y: randomFloat(minY, maxY, rng),
  };
}

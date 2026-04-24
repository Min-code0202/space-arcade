import type { Point } from '../types/game';

export function distanceBetween(a: Point, b: Point): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;

  return Math.hypot(dx, dy);
}

export function isPositionSeparated(
  candidate: Point,
  points: Point[],
  minDistance: number,
): boolean {
  return points.every((point) => distanceBetween(candidate, point) >= minDistance);
}

import type { CharacterType, Phase2Config, Phase2Entity, Point, Size } from '../types/game';
import { getPlayfieldScale } from './playfieldScale';
import { getPhase2HoleSize, resolvePhase2EntitySize } from './phase2Layout';
import type { RandomSource } from './seededRandom';
import { randomInt } from './randomPosition';

export interface Phase2SpawnBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function pickCharacterType(
  rabbitProbability: number,
  rng: RandomSource,
): CharacterType {
  return rng.next() < rabbitProbability ? 'rabbit' : 'fox';
}

function resolveSpawnPadding(config: Phase2Config, area: Size) {
  const scale = getPlayfieldScale(area);

  return {
    top: Math.max(Math.round(config.safePadding.top * scale), Math.max(10, area.height * 0.015)),
    right: Math.max(Math.round(config.safePadding.right * scale), Math.max(10, area.width * 0.015)),
    bottom: Math.max(Math.round(config.safePadding.bottom * scale), Math.max(8, area.height * 0.012)),
    left: Math.max(Math.round(config.safePadding.left * scale), Math.max(10, area.width * 0.015)),
  };
}

function resolveSpawnBounds(
  area: Size,
  entitySize: number,
  padding: ReturnType<typeof resolveSpawnPadding>,
): Phase2SpawnBounds | null {
  const horizontalInset = Math.max(
    Math.round(entitySize / 2),
    Math.round(entitySize * 0.42),
  );
  const verticalInset = Math.max(18, Math.round(entitySize * 0.34));
  const minX = padding.left + horizontalInset;
  const maxX = area.width - padding.right - horizontalInset;
  const minY = padding.top + verticalInset;
  const maxY = area.height - padding.bottom - verticalInset;

  if (minX >= maxX || minY >= maxY) {
    return null;
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
  };
}

function randomPositionInBounds(
  bounds: Phase2SpawnBounds,
  rng: RandomSource,
): Point {
  return {
    x: rng.nextFloat(bounds.minX, bounds.maxX),
    y: rng.nextFloat(bounds.minY, bounds.maxY),
  };
}

function shuffleBounds(
  bounds: Phase2SpawnBounds[],
  rng: RandomSource,
) {
  const shuffled = [...bounds];

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = rng.nextInt(0, index);
    [shuffled[index], shuffled[swapIndex]] = [
      shuffled[swapIndex],
      shuffled[index],
    ];
  }

  return shuffled;
}

function isPhase2PositionSeparated(
  candidate: Point,
  points: Point[],
  radialDistance: number,
  minHorizontalGap: number,
  minVerticalGap: number,
) {
  return points.every((point) => {
    const dx = Math.abs(candidate.x - point.x);
    const dy = Math.abs(candidate.y - point.y);

    if (dx < minHorizontalGap && dy < minVerticalGap) {
      return false;
    }

    return Math.hypot(dx, dy) >= radialDistance;
  });
}

export function createPhase2BurstBounds(
  config: Phase2Config,
  area: Size,
  rng: RandomSource,
) {
  const spawnPadding = resolveSpawnPadding(config, area);
  const entitySize = resolvePhase2EntitySize(area);
  const holeSize = getPhase2HoleSize(entitySize);
  const bounds = resolveSpawnBounds(area, holeSize, spawnPadding);

  if (!bounds) {
    return [];
  }

  const width = bounds.maxX - bounds.minX;
  const height = bounds.maxY - bounds.minY;
  const columns = 4;
  const rows = 3;
  const columnWidth = width / columns;
  const rowHeight = height / rows;

  if (columnWidth < holeSize * 0.76 || rowHeight < holeSize * 0.86) {
    return [bounds];
  }

  const insetX = Math.min(12, columnWidth * 0.1);
  const insetY = Math.min(12, rowHeight * 0.1);
  const burstBounds: Phase2SpawnBounds[] = [];

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const cellMinX = bounds.minX + columnWidth * column;
      const cellMaxX = cellMinX + columnWidth;
      const cellMinY = bounds.minY + rowHeight * row;
      const cellMaxY = cellMinY + rowHeight;

      burstBounds.push({
        minX: cellMinX + insetX,
        maxX: cellMaxX - insetX,
        minY: cellMinY + insetY,
        maxY: cellMaxY - insetY,
      });
    }
  }

  return shuffleBounds(burstBounds, rng);
}

export function createPhase2Entity({
  now,
  config,
  area,
  activeEntities,
  preferredBounds,
  rng,
}: {
  now: number;
  config: Phase2Config;
  area: Size;
  activeEntities: Phase2Entity[];
  preferredBounds?: Phase2SpawnBounds;
  rng: RandomSource;
}): Phase2Entity | null {
  const occupiedPoints = activeEntities.map((entity) => entity.position);
  const spawnPadding = resolveSpawnPadding(config, area);
  const entitySize = resolvePhase2EntitySize(area);
  const holeSize = getPhase2HoleSize(entitySize);
  const spawnBounds = resolveSpawnBounds(area, holeSize, spawnPadding);
  const visualSpacing = Math.round(holeSize + entitySize * 0.64);
  const minHorizontalGap = Math.round(holeSize * 1.08);
  const minVerticalGap = Math.round(entitySize * 0.94);
  const requiredDistance = Math.max(
    config.minDistance,
    visualSpacing,
  );

  if (!spawnBounds) {
    return null;
  }

  for (let attempt = 0; attempt < config.maxSpawnAttempts; attempt += 1) {
    const shouldUsePreferredBounds =
      preferredBounds && attempt < Math.ceil(config.maxSpawnAttempts * 0.9);
    const position = randomPositionInBounds(
      shouldUsePreferredBounds ? preferredBounds : spawnBounds,
      rng,
    );

    if (
      !isPhase2PositionSeparated(
        position,
        occupiedPoints,
        requiredDistance,
        minHorizontalGap,
        minVerticalGap,
      )
    ) {
      continue;
    }

    return {
      id: `phase2-${now}-${attempt}-${rng.nextId()}`,
      kind: 'phase2',
      position,
      size: entitySize,
      type: pickCharacterType(config.rabbitProbability, rng),
      state: 'spawning',
      createdAt: now,
      expiresAt:
        now + randomInt(config.visibleDurationMs.min, config.visibleDurationMs.max, rng),
      clicked: false,
    };
  }

  return null;
}

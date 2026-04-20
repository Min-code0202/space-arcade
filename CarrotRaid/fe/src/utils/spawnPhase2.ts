import type { CharacterType, Phase2Config, Phase2Entity, Size } from '../types/game';
import { isPositionSeparated } from './collision';
import { generateRandomPosition, randomInt } from './randomPosition';

function pickCharacterType(rabbitProbability: number): CharacterType {
  return Math.random() < rabbitProbability ? 'rabbit' : 'fox';
}

function resolveSpawnPadding(config: Phase2Config, area: Size) {
  return {
    top: Math.min(config.safePadding.top, Math.max(28, area.height * 0.05)),
    right: Math.min(config.safePadding.right, Math.max(18, area.width * 0.035)),
    bottom: Math.min(config.safePadding.bottom, Math.max(18, area.height * 0.05)),
    left: Math.min(config.safePadding.left, Math.max(18, area.width * 0.035)),
  };
}

export function createPhase2Entity({
  now,
  config,
  area,
  activeEntities,
}: {
  now: number;
  config: Phase2Config;
  area: Size;
  activeEntities: Phase2Entity[];
}): Phase2Entity | null {
  const occupiedPoints = activeEntities.map((entity) => entity.position);
  const spawnPadding = resolveSpawnPadding(config, area);
  const requiredDistance = Math.max(
    config.minDistance,
    config.entitySize + 12,
  );

  for (let attempt = 0; attempt < config.maxSpawnAttempts; attempt += 1) {
    const position = generateRandomPosition({
      area,
      padding: spawnPadding,
      entitySize: config.entitySize,
    });

    if (!position) {
      return null;
    }

    if (!isPositionSeparated(position, occupiedPoints, requiredDistance)) {
      continue;
    }

    return {
      id: `phase2-${now}-${attempt}-${Math.random().toString(36).slice(2, 8)}`,
      kind: 'phase2',
      position,
      size: config.entitySize,
      type: pickCharacterType(config.rabbitProbability),
      state: 'spawning',
      createdAt: now,
      expiresAt:
        now + randomInt(config.visibleDurationMs.min, config.visibleDurationMs.max),
      clicked: false,
    };
  }

  return null;
}

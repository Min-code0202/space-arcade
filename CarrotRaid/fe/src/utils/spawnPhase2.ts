import type { CharacterType, Phase2Config, Phase2Entity, Size } from '../types/game';
import { isPositionSeparated } from './collision';
import { generateRandomPosition, randomInt } from './randomPosition';

function pickCharacterType(rabbitProbability: number): CharacterType {
  return Math.random() < rabbitProbability ? 'rabbit' : 'fox';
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

  for (let attempt = 0; attempt < config.maxSpawnAttempts; attempt += 1) {
    const position = generateRandomPosition({
      area,
      padding: config.safePadding,
      entitySize: config.entitySize,
    });

    if (!position) {
      return null;
    }

    if (!isPositionSeparated(position, occupiedPoints, config.minDistance)) {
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

import type { CharacterType, Phase2Config, Phase2Entity } from '../types/game';
import { PHASE2_HOLE_SLOTS } from '../config/gameConfig';
import type { RandomSource } from './seededRandom';
import { randomInt } from './randomPosition';

function pickCharacterType(
  rabbitProbability: number,
  rng: RandomSource,
): CharacterType {
  return rng.next() < rabbitProbability ? 'rabbit' : 'fox';
}

export function createPhase2Entity({
  now,
  activeSlotIndices,
  config,
  visibleDurationMs,
  forcedType,
  isGolden,
  rng,
}: {
  now: number;
  activeSlotIndices: number[];
  config: Phase2Config;
  visibleDurationMs: number;
  forcedType?: CharacterType;
  isGolden?: boolean;
  rng: RandomSource;
}): Phase2Entity | null {
  const availableSlots = PHASE2_HOLE_SLOTS.filter(
    (slot) => !activeSlotIndices.includes(slot.index),
  );

  if (availableSlots.length === 0) {
    return null;
  }

  const slot = availableSlots[randomInt(0, availableSlots.length - 1, rng)];
  const type = forcedType ?? pickCharacterType(config.rabbitProbability, rng);

  return {
    id: `phase2-${slot.index}-${now}-${rng.nextId()}`,
    kind: 'phase2',
    slotIndex: slot.index,
    type,
    state: 'spawning',
    createdAt: now,
    expiresAt: now + visibleDurationMs,
    clicked: false,
    isGolden,
  };
}

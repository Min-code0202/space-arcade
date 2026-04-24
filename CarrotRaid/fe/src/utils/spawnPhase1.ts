import type { CharacterType, Phase1Config, Phase1SlotEntity } from '../types/game';
import { HOLE_SLOTS } from '../config/gameConfig';
import type { RandomSource } from './seededRandom';
import { randomInt } from './randomPosition';

function pickCharacterType(
  rabbitProbability: number,
  rng: RandomSource,
): CharacterType {
  return rng.next() < rabbitProbability ? 'rabbit' : 'fox';
}

export function createPhase1Entity({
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
  config: Phase1Config;
  visibleDurationMs: number;
  forcedType?: CharacterType;
  isGolden?: boolean;
  rng: RandomSource;
}): Phase1SlotEntity | null {
  const availableSlots = HOLE_SLOTS.filter(
    (slot) => !activeSlotIndices.includes(slot.index),
  );

  if (availableSlots.length === 0) {
    return null;
  }

  const slot = availableSlots[randomInt(0, availableSlots.length - 1, rng)];
  const type = forcedType ?? pickCharacterType(config.rabbitProbability, rng);

  return {
    id: `phase1-${slot.index}-${now}-${rng.nextId()}`,
    kind: 'phase1',
    slotIndex: slot.index,
    type,
    state: 'spawning',
    createdAt: now,
    expiresAt: now + visibleDurationMs,
    clicked: false,
    isGolden,
  };
}

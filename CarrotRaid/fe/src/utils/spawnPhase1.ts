import type { CharacterType, Phase1Config, Phase1SlotEntity } from '../types/game';
import { HOLE_SLOTS } from '../config/gameConfig';
import { randomInt } from './randomPosition';

function pickCharacterType(rabbitProbability: number): CharacterType {
  return Math.random() < rabbitProbability ? 'rabbit' : 'fox';
}

export function createPhase1Entity({
  now,
  activeSlotIndices,
  config,
}: {
  now: number;
  activeSlotIndices: number[];
  config: Phase1Config;
}): Phase1SlotEntity | null {
  const availableSlots = HOLE_SLOTS.filter(
    (slot) => !activeSlotIndices.includes(slot.index),
  );

  if (availableSlots.length === 0) {
    return null;
  }

  const slot = availableSlots[randomInt(0, availableSlots.length - 1)];

  return {
    id: `phase1-${slot.index}-${now}-${Math.random().toString(36).slice(2, 8)}`,
    kind: 'phase1',
    slotIndex: slot.index,
    type: pickCharacterType(config.rabbitProbability),
    state: 'spawning',
    createdAt: now,
    expiresAt: now + config.visibleDurationMs,
    clicked: false,
  };
}

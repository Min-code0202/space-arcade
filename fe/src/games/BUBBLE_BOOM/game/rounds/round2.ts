import type { GameState, RoundConfig } from "../types";

type RandomFn = (min: number, max: number) => number;
type RandomIntFn = (min: number, max: number) => number;

export const isRound2 = (roundIdx: number): boolean => roundIdx === 1;

export const pickRound2DecoyTargetWeighted = (range: [number, number], randomUnit: () => number): number => {
  if (range[0] === range[1]) return range[0];
  return randomUnit() < 0.75 ? range[0] : range[1];
};

export const assignFixedFastBubblesForRound2 = (
  state: GameState,
  config: RoundConfig,
  randomInt: RandomIntFn,
  randomUnit: () => number
): void => {
  const fastRange = config.fastRange ?? [2, 4];
  const fastCount = randomInt(fastRange[0], fastRange[1]);
  const numbers = Array.from({ length: config.targetCount }, (_, i) => i + 1);
  for (let i = numbers.length - 1; i > 0; i -= 1) {
    const j = Math.floor(randomUnit() * (i + 1));
    [numbers[i], numbers[j]] = [numbers[j], numbers[i]];
  }

  const selected = numbers.slice(0, Math.min(fastCount, numbers.length));
  const speedByNumber: Record<number, number> = {};
  for (const n of selected) {
    speedByNumber[n] = 6.5;
  }

  state.round2FastNumbers = selected;
  state.round2FastSpeedByNumber = speedByNumber;
  for (const bubble of state.bubbles) {
    if (bubble.isPopped || bubble.isDecoy) continue;
    bubble.speedMultiplier = speedByNumber[bubble.number] ?? 1;
  }
};

export const applyRound2DynamicModifiers = (
  state: GameState,
  config: RoundConfig,
  now: number,
  canvas: { width: number; height: number },
  random: RandomFn,
  randomInt: RandomIntFn,
  randomUnit: () => number
): void => {
  if (!isRound2(state.roundIdx)) return;
  if (now < state.hazardLockUntil) return;

  const decoyRange = config.decoyRange ?? [2, 3];
  for (const bubble of state.bubbles) {
    if (bubble.isPopped || bubble.isDecoy) continue;
    bubble.speedMultiplier = state.round2FastSpeedByNumber[bubble.number] ?? 1;
  }

  if (state.round2DecoyTarget <= 0) {
    state.round2DecoyTarget = randomInt(decoyRange[0], decoyRange[1]);
  }
  state.round2DecoyTarget = Math.max(decoyRange[0], Math.min(decoyRange[1], state.round2DecoyTarget));

  const activeDecoys = state.bubbles.filter((b) => !b.isPopped && b.isDecoy);
  if (activeDecoys.length > state.round2DecoyTarget) {
    let removeCount = activeDecoys.length - state.round2DecoyTarget;
    for (const decoy of activeDecoys) {
      if (removeCount <= 0) break;
      decoy.isPopped = true;
      decoy.poppedAt = now;
      removeCount -= 1;
    }
  }

  const livingForCollision = () => state.bubbles.filter((b) => !b.isPopped);
  let currentDecoyCount = state.bubbles.filter((b) => !b.isPopped && b.isDecoy).length;
  while (currentDecoyCount < state.round2DecoyTarget) {
    let placed = false;
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const x = random(56, canvas.width - 56);
      const y = random(56, canvas.height - 70);
      const overlapped = livingForCollision().some((b) => Math.hypot(x - b.x, y - b.y) < b.r + 34);
      if (overlapped) continue;

      const angle = random(0, Math.PI * 2);
      state.bubbles.push({
        number: randomInt(1, config.targetCount),
        x,
        y,
        r: 24,
        vx: Math.cos(angle) * random(config.speed * 0.45, config.speed * 0.9),
        vy: Math.sin(angle) * random(config.speed * 0.45, config.speed * 0.9),
        wobbleSeed: random(0, 1000),
        isDecoy: true,
        speedMultiplier: 1,
        isPopped: false,
        poppedAt: 0
      });
      currentDecoyCount += 1;
      placed = true;
      break;
    }
    if (!placed) break;
  }

  state.round2NextModifierAt = now + random(2800, 4200);
  if (randomUnit() < 0.3) {
    state.round2DecoyTarget = randomInt(decoyRange[0], decoyRange[1]);
  }
};

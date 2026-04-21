export type GameSeed = number | string;

export interface RandomSource {
  next: () => number;
  nextInt: (min: number, max: number) => number;
  nextFloat: (min: number, max: number) => number;
  nextId: (length?: number) => string;
}

function hashSeed(seed: GameSeed) {
  const value = String(seed);
  let hash = 2166136261;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

function fallbackSeed() {
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    return values[0];
  }

  return Date.now();
}

export function createSeededRandom(seed?: GameSeed): RandomSource {
  let state = hashSeed(seed ?? fallbackSeed());

  const next = () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    nextInt(min, max) {
      return Math.floor(next() * (max - min + 1)) + min;
    },
    nextFloat(min, max) {
      return next() * (max - min) + min;
    },
    nextId(length = 6) {
      const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
      let result = "";

      for (let index = 0; index < length; index += 1) {
        result += chars[Math.floor(next() * chars.length)];
      }

      return result;
    },
  };
}

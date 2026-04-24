export type RandomFn = () => number;

const toUint32 = (value: number): number => (value >>> 0) % 0x100000000;

export const createSeededRandom = (seed: number): RandomFn => {
  let state = toUint32(seed);
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const shuffleWithRng = <T,>(items: T[], rand: RandomFn): T[] => {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
};

export const pickOneWithRng = <T,>(items: T[], rand: RandomFn): T | undefined => {
  if (items.length === 0) return undefined;
  return items[Math.floor(rand() * items.length)];
};

const toKstDate = (date: Date): Date => {
  const utcMillis = date.getTime() + date.getTimezoneOffset() * 60000;
  return new Date(utcMillis + 9 * 60 * 60000);
};

export const getKstMinuteSeed = (date: Date = new Date()): number => {
  const kst = toKstDate(date);
  const yyyy = kst.getUTCFullYear();
  const mm = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(kst.getUTCDate()).padStart(2, "0");
  const hh = String(kst.getUTCHours()).padStart(2, "0");
  const mi = String(kst.getUTCMinutes()).padStart(2, "0");
  return Number(`${yyyy}${mm}${dd}${hh}${mi}`);
};

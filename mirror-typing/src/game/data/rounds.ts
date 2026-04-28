import type { RoundData, RoundGimmick, RoundNumber, RoundQuestion, WordPattern } from "../types";
import { createSeededRandom, shuffleWithRng } from "../utils/random";
import { WORD_BANK } from "./wordBank";

type RoundRule = {
  round: RoundNumber;
  label: string;
  title: string;
  speedMs: number;
  minLength: number;
  maxLength: number;
  count: number;
  withoutReflectionRatio: number;
  gimmicks?: RoundGimmick[];
};

const ROUND_RULES: RoundRule[] = [
  {
    round: 1,
    label: "Round 1 - Truth World",
    title: "성의 복도",
    speedMs: 5000,
    minLength: 2,
    maxLength: 2,
    count: 8,
    withoutReflectionRatio: 0.3
  },
  {
    round: 2,
    label: "Round 2 - Reflection World",
    title: "반전된 세계",
    speedMs: 4000,
    minLength: 2,
    maxLength: 3,
    count: 10,
    withoutReflectionRatio: 0.6
  },
  {
    round: 3,
    label: "Round 3 - Shattered Mirror",
    title: "깨진 거울",
    speedMs: 3500,
    minLength: 3,
    maxLength: 3,
    count: 10,
    withoutReflectionRatio: 0.55,
    gimmicks: ["shake", "blink", "double-reflection", "shard-cover"]
  }
];

const countSyllables = (word: string): number => Array.from(word).length;

const ensureNoAdjacentDuplicate = (words: string[]): string[] => {
  if (words.length < 2) return words;
  const next = [...words];
  for (let i = 1; i < next.length; i += 1) {
    if (next[i] !== next[i - 1]) continue;
    const swapIndex = next.findIndex((candidate, idx) => idx > i && candidate !== next[i - 1]);
    if (swapIndex !== -1) [next[i], next[swapIndex]] = [next[swapIndex], next[i]];
  }
  return next;
};

const buildQuestionPatterns = (count: number, withoutReflectionRatio: number, rand: () => number): WordPattern[] => {
  const withoutCount = Math.max(1, Math.round(count * withoutReflectionRatio));
  const base: WordPattern[] = [
    ...Array.from({ length: withoutCount }, () => "without-reflection" as const),
    ...Array.from({ length: Math.max(0, count - withoutCount) }, () => "with-reflection" as const)
  ];
  return shuffleWithRng(base, rand);
};

const pickWordsForRound = (rule: RoundRule, rand: () => number): string[] => {
  const candidates = WORD_BANK.filter((entry) => {
    const length = countSyllables(entry.word);
    return length >= rule.minLength && length <= rule.maxLength;
  }).map((entry) => entry.word);

  const uniqueCandidates = Array.from(new Set(candidates));
  const shuffled = shuffleWithRng(uniqueCandidates, rand);

  if (shuffled.length >= rule.count) return ensureNoAdjacentDuplicate(shuffled.slice(0, rule.count));

  const extended: string[] = [];
  while (extended.length < rule.count) {
    extended.push(...shuffleWithRng(uniqueCandidates, rand));
  }
  return ensureNoAdjacentDuplicate(extended.slice(0, rule.count));
};

const assignGimmicks = (count: number, gimmicks: RoundGimmick[] | undefined, rand: () => number): RoundGimmick[] => {
  if (!gimmicks || gimmicks.length === 0) return Array.from({ length: count }, () => "none" as RoundGimmick);
  return Array.from({ length: count }, () => {
    const idx = Math.floor(rand() * gimmicks.length);
    return gimmicks[idx];
  });
};

const buildQuestions = (rule: RoundRule, rand: () => number): RoundQuestion[] => {
  const words = pickWordsForRound(rule, rand);
  const patterns = buildQuestionPatterns(words.length, rule.withoutReflectionRatio, rand);
  const gimmicks = assignGimmicks(words.length, rule.gimmicks, rand);

  return words.map((word, index) => ({
    word,
    pattern: patterns[index] ?? "with-reflection",
    gimmick: gimmicks[index] ?? "none"
  }));
};

export const createRoundSet = (seed: number): RoundData[] => {
  const rand = createSeededRandom(seed);
  return ROUND_RULES.map((rule) => ({
    round: rule.round,
    label: rule.label,
    title: rule.title,
    speedMs: rule.speedMs,
    questions: buildQuestions(rule, rand)
  }));
};

export const WORD_BANK_SIZE = WORD_BANK.length;
export const TOTAL_ROUNDS = ROUND_RULES.length;
export const TOTAL_QUESTIONS_ALL_ROUNDS = ROUND_RULES.reduce((sum, rule) => sum + rule.count, 0);

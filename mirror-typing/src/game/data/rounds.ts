import type { RoundData, RoundQuestion, WordPattern } from "../types";
import { createSeededRandom, shuffleWithRng } from "../utils/random";
import { WORD_BANK } from "./wordBank";

type RoundRule = {
  round: 1 | 2;
  label: string;
  speedMs: number;
  minLength: number;
  maxLength: number;
  count: number;
  withoutReflectionRatio: number;
};

const ROUND_RULES: RoundRule[] = [
  {
    round: 1,
    label: "Round 1 - Truth World",
    speedMs: 5600,
    minLength: 2,
    maxLength: 2,
    count: 10,
    withoutReflectionRatio: 0.35
  },
  {
    round: 2,
    label: "Round 2 - Reflection World",
    speedMs: 4700,
    minLength: 2,
    maxLength: 3,
    count: 10,
    withoutReflectionRatio: 0.65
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

const buildQuestions = (rule: RoundRule, rand: () => number): RoundQuestion[] => {
  const words = pickWordsForRound(rule, rand);
  const patterns = buildQuestionPatterns(words.length, rule.withoutReflectionRatio, rand);

  return words.map((word, index) => ({
    word,
    pattern: patterns[index] ?? "with-reflection"
  }));
};

export const createRoundSet = (seed: number): RoundData[] => {
  const rand = createSeededRandom(seed);
  return ROUND_RULES.map((rule) => ({
    round: rule.round,
    label: rule.label,
    speedMs: rule.speedMs,
    questions: buildQuestions(rule, rand)
  }));
};

export const WORD_BANK_SIZE = WORD_BANK.length;

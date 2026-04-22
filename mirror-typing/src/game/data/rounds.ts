import type { RoundData, RoundQuestion, WordPattern } from "../types";
import { createSeededRandom, shuffleWithRng } from "../utils/random";

type WordEntry = {
  word: string;
  category: "castle" | "daily";
};

type RoundRule = {
  round: 1 | 2;
  label: string;
  speedMs: number;
  minLength: number;
  maxLength: number;
  count: number;
  withoutReflectionRatio: number;
};

const WORD_BANK: WordEntry[] = [
  // 2 syllables
  { word: "사과", category: "daily" },
  { word: "포도", category: "daily" },
  { word: "거울", category: "daily" },
  { word: "박쥐", category: "castle" },
  { word: "성주", category: "castle" },
  { word: "장미", category: "daily" },
  { word: "촛대", category: "castle" },
  { word: "마늘", category: "daily" },
  { word: "안개", category: "castle" },
  { word: "열쇠", category: "daily" },
  { word: "비밀", category: "daily" },
  { word: "은검", category: "castle" },
  { word: "물약", category: "castle" },
  { word: "석상", category: "castle" },
  { word: "천장", category: "castle" },
  { word: "서랍", category: "daily" },
  { word: "커튼", category: "daily" },
  { word: "촛불", category: "castle" },
  { word: "복도", category: "castle" },
  { word: "문틈", category: "castle" },
  { word: "고서", category: "castle" },
  { word: "성벽", category: "castle" },
  { word: "정원", category: "daily" },
  { word: "낙엽", category: "daily" },
  { word: "시계", category: "daily" },
  { word: "편지", category: "daily" },
  { word: "단서", category: "daily" },
  { word: "나침", category: "daily" },
  { word: "향초", category: "daily" },
  { word: "장갑", category: "daily" },
  { word: "식탁", category: "daily" },
  { word: "창문", category: "daily" },
  { word: "달빛", category: "castle" },
  { word: "그늘", category: "castle" },
  { word: "등불", category: "castle" },
  { word: "비석", category: "castle" },
  { word: "회랑", category: "castle" },
  { word: "서재", category: "castle" },
  { word: "흉터", category: "castle" },
  { word: "묘지", category: "castle" },
  { word: "열매", category: "daily" },
  { word: "우산", category: "daily" },
  { word: "모자", category: "daily" },
  { word: "바늘", category: "daily" },
  { word: "손수", category: "daily" },
  // 3 syllables
  { word: "벽난로", category: "castle" },
  { word: "그림자", category: "castle" },
  { word: "십자가", category: "castle" },
  { word: "나침반", category: "daily" },
  { word: "성배석", category: "castle" },
  { word: "가로등", category: "daily" },
  { word: "오르골", category: "daily" },
  { word: "정원문", category: "castle" },
  { word: "초상화", category: "castle" },
  { word: "지하실", category: "castle" },
  { word: "방명록", category: "daily" },
  { word: "도서관", category: "castle" },
  { word: "비밀문", category: "castle" },
  { word: "가고일", category: "castle" },
  { word: "비단길", category: "daily" },
  { word: "장미꽃", category: "daily" },
  { word: "돌문짝", category: "castle" },
  { word: "장식검", category: "castle" },
  { word: "달빛문", category: "castle" },
  { word: "안개문", category: "castle" },
  { word: "저녁빛", category: "daily" },
  { word: "성문앞", category: "castle" },
  { word: "은빛칼", category: "castle" },
  { word: "비밀방", category: "castle" },
  { word: "마늘꽃", category: "daily" },
  { word: "고성문", category: "castle" },
  { word: "회중시", category: "daily" },
  { word: "검은안", category: "castle" },
  { word: "푸른문", category: "castle" },
  { word: "별빛창", category: "daily" },
  { word: "모래시", category: "daily" },
  { word: "밤안개", category: "castle" },
  { word: "쇠사슬", category: "castle" },
  { word: "은촛대", category: "castle" },
  { word: "암호문", category: "castle" }
];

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

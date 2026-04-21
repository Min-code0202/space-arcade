import type { RoundData } from "../types";

export const rounds: RoundData[] = [
  {
    round: 1,
    label: "Round 1 - 상단 원본 기준",
    speedMs: 5600,
    questions: [
      { word: "사과", pattern: "with-reflection" },
      { word: "포도", pattern: "without-reflection", batInterference: true },
      { word: "나비", pattern: "with-reflection" },
      { word: "바다", pattern: "without-reflection", batInterference: true },
      { word: "달빛", pattern: "with-reflection" },
      { word: "유령", pattern: "without-reflection", batInterference: true },
      { word: "성문", pattern: "with-reflection" },
      { word: "거울", pattern: "without-reflection", batInterference: true },
      { word: "박쥐", pattern: "with-reflection" }
    ]
  },
  {
    round: 2,
    label: "Round 2 - 하단 원본 기준",
    speedMs: 3800,
    questions: [
      { word: "마법", pattern: "with-reflection" },
      { word: "그림자", pattern: "without-reflection", batInterference: true },
      { word: "고양이", pattern: "with-reflection" },
      { word: "딸기", pattern: "without-reflection" },
      { word: "바나나", pattern: "with-reflection" },
      { word: "토마토", pattern: "without-reflection", batInterference: true },
      { word: "성문", pattern: "with-reflection" },
      { word: "달빛", pattern: "without-reflection" },
      { word: "유령", pattern: "with-reflection", batInterference: true },
      { word: "거울", pattern: "without-reflection" },
      { word: "박쥐", pattern: "with-reflection", batInterference: true }
    ]
  }
];

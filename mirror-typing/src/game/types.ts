export type GamePhase = "start" | "playing" | "round-clear" | "result";
export type WordPattern = "with-reflection" | "without-reflection";
export type FeedbackState = "idle" | "correct" | "wrong";
export type NPCType = "intro" | "hint" | "round";

export type RoundQuestion = {
  word: string;
  pattern: WordPattern;
  batInterference?: boolean;
};

export type RoundData = {
  round: 1 | 2;
  label: string;
  speedMs: number;
  questions: RoundQuestion[];
};

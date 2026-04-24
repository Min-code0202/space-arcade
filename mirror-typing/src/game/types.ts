export type GamePhase = "start" | "chapter-intro" | "playing" | "round-clear" | "result";
export type WordPattern = "with-reflection" | "without-reflection";
export type FeedbackState = "idle" | "correct" | "wrong";
export type NPCType = "intro" | "hint" | "round";
export type InputMatchState = "idle" | "match" | "mismatch";
export type NPCReaction = "idle" | "happy" | "sad";
export type RoundNumber = 1 | 2 | 3;
export type RoundGimmick = "none" | "shake" | "blink" | "double-reflection" | "shard-cover";

export type RoundQuestion = {
  word: string;
  pattern: WordPattern;
  gimmick?: RoundGimmick;
  batInterference?: boolean;
};

export type RoundData = {
  round: RoundNumber;
  label: string;
  title: string;
  speedMs: number;
  questions: RoundQuestion[];
};

export type ScoreBreakdown = {
  base: number;
  timeBonus: number;
  perfectBonus: number;
  multiplier: number;
  total: number;
  isPerfect: boolean;
};

export type GameResult = {
  score: number;
  maxCombo: number;
  perfectCount: number;
  round1Score: number;
  round2Score: number;
  round3Score: number;
};

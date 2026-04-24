import type { RoundNumber, WordPattern } from "../types";
import { reverseWord } from "./text";

export const getExpectedInput = (_round: RoundNumber, word: string, pattern: WordPattern): string =>
  pattern === "with-reflection" ? word : reverseWord(word);

import type { WordPattern } from "../types";
import { reverseWord } from "./text";

export const getExpectedInput = (_round: 1 | 2, word: string, pattern: WordPattern): string =>
  pattern === "with-reflection" ? word : reverseWord(word);

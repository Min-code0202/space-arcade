/** 백엔드 `GO_SEQUENCE_SECONDS`와 동기 */
export const GO_SEQUENCE_MS = 4000;

export const WORD_MOTIONS = [
  "SPIN_360",
  "WOBBLE",
  "PULSE_BEAT",
  "SIDE_SLIDE",
  "VERT_BOUNCE",
  "GHOST_FADE",
  "LETTER_DANCE",
  "SHRINK_GROW",
] as const;

export type WordMotion = (typeof WORD_MOTIONS)[number];

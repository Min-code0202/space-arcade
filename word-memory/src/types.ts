/**
 * 단어 외우기 게임 (Word Memory)
 *
 * 흐름: MEMORIZE(30s) → INPUT(60s) → DONE
 *   - 비석 무너지는 연출은 INPUT 시작과 동시에 overlay로 재생 (로직 블로킹 X)
 *   - 점수 = 맞힌 단어 개수 (단순)
 */

export type GamePhase = 'MEMORIZE' | 'INPUT' | 'DONE';

/** 서버가 게임 시작 시 내려주는 페이로드 */
export interface WordMemoryPayload {
  words: string[]; // 30개 단어
}

/** 입력 피드백 (틀림/중복 표시용) */
export type InputFeedback =
  | { kind: 'correct'; word: string }
  | { kind: 'wrong'; word: string }
  | { kind: 'duplicate'; word: string }
  | null;

export const MEMORIZE_DURATION_MS = 30_000;
export const INPUT_DURATION_MS = 60_000;
export const PROGRESS_THROTTLE_MS = 200;
/**
 * 닉네임 / 방 이름 같은 사용자 입력 텍스트 공용 검증.
 *
 * 규칙
 * - 2글자 이상
 * - 띄어쓰기(공백·탭 등 모든 whitespace) 사용 금지
 * - 영문/한글/숫자/특수문자 허용
 * - 한글 자음(ㄱ-ㅎ) / 모음(ㅏ-ㅣ) 단독 사용 금지
 *   (Hangul Compatibility Jamo: U+3131-U+3163, "ㅁㄱㅇ"/"ㅓㅑㅣ" 같은 미완성 한글 차단)
 * - 금칙어(욕설/비하/성적 표현 등) 포함 금지 — forbiddenWords.ts 참고
 */

import { FORBIDDEN_WORDS } from "./forbiddenWords";

const STANDALONE_HANGUL_JAMO = /[ㄱ-ㅣ]/;
const WHITESPACE = /\s/;
const MIN_LENGTH = 2;

export type ValidationResult =
  | { valid: true }
  | { valid: false; message: string };

export function validateName(raw: string): ValidationResult {
  if (WHITESPACE.test(raw)) {
    return {
      valid: false,
      message: "띄어쓰기는 사용할 수 없습니다.",
    };
  }
  if (raw.length < MIN_LENGTH) {
    return {
      valid: false,
      message: `${MIN_LENGTH}글자 이상 입력해주세요.`,
    };
  }
  if (STANDALONE_HANGUL_JAMO.test(raw)) {
    return {
      valid: false,
      message: "한글 자음/모음만 단독으로 사용할 수 없습니다.",
    };
  }
  for (const word of FORBIDDEN_WORDS) {
    if (raw.includes(word)) {
      return {
        valid: false,
        message: "사용할 수 없는 단어가 포함되어 있습니다.",
      };
    }
  }
  return { valid: true };
}

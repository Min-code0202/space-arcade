/**
 * MZ 라운드에서 단어를 공백 없이 연속 입력할 때의 총 글자 수.
 * 한글 음절·영문·숫자·단어 내 공백 등은 모두 Unicode 코드포인트 1글자로 센다.
 */
export function mzRoundTargetCodePointCount(words: readonly string[]): number {
  let n = 0;
  for (const w of words) {
    n += [...w].length;
  }
  return n;
}

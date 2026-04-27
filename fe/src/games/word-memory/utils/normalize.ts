/**
 * 단어 정규화 유틸
 *
 * 왜 별도 함수로 분리했나?
 *   - 정답 Set을 만들 때와 사용자 입력을 비교할 때 "같은 규칙"으로 정규화해야 함
 *   - 한 군데서만 바뀌면 대참사 → 단일 진실 공급원(Single Source of Truth)
 *
 * 왜 정규식 안 쓰나?
 *   - toLowerCase() + trim()이 정규식보다 빠르고 명확함
 *   - 60초 동안 핫패스에서 수십 번 호출되는 함수
 */
export function normalizeWord(raw: string): string {
  return raw.trim().toLowerCase();
}

/**
 * 정답 단어 목록으로부터 빠른 조회용 Set 생성
 * 한 번만 호출하고 메모이즈해서 쓸 것 (useMemo)
 */
export function buildAnswerSet(words: string[]): Set<string> {
  return new Set(words.map(normalizeWord));
}
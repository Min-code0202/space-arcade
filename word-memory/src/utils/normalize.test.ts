import { describe, it, expect } from 'vitest';
import { normalizeWord, buildAnswerSet } from './normalize';

/**
 * 동등 규칙: be/.../wordmemory/service/WordMemoryValidator.normalize()
 * 양쪽 다 trim + toLowerCase. 한쪽 바뀌면 정답이 오답으로 뒤집힘.
 */
describe('normalizeWord', () => {
  it('앞뒤 공백 제거', () => {
    expect(normalizeWord('  사과  ')).toBe('사과');
    expect(normalizeWord('\thello\n')).toBe('hello');
  });

  it('영문 대소문자 lowercase 통일', () => {
    expect(normalizeWord('HELLO')).toBe('hello');
    expect(normalizeWord('Hello')).toBe('hello');
  });

  it('한글은 글자 자체는 보존', () => {
    expect(normalizeWord(' 강아지 ')).toBe('강아지');
    expect(normalizeWord('토끼')).toBe('토끼');
  });

  it('빈 문자열·공백뿐인 입력 → 빈 문자열', () => {
    expect(normalizeWord('')).toBe('');
    expect(normalizeWord('   ')).toBe('');
  });
});

describe('buildAnswerSet', () => {
  it('정규화된 단어 Set을 생성', () => {
    const set = buildAnswerSet(['Apple', '  BANANA  ', '사과']);
    expect(set.has('apple')).toBe(true);
    expect(set.has('banana')).toBe(true);
    expect(set.has('사과')).toBe(true);
  });

  it('중복 단어는 자동 제거 (Set 특성)', () => {
    const set = buildAnswerSet(['apple', 'APPLE', '  apple  ']);
    expect(set.size).toBe(1);
  });
});

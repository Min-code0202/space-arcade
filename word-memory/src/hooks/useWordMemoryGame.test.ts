import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useWordMemoryGame } from './useWordMemoryGame';
import {
  MEMORIZE_DURATION_MS,
  INPUT_DURATION_MS,
  PROGRESS_THROTTLE_MS,
} from '../types';

/**
 * 게임 상태 머신·정답 카운팅·throttle·완료 처리 통합 테스트.
 *
 * 모든 시간 의존 동작은 fakeTimers로 제어. 실제 90초 기다리지 않음.
 */
describe('useWordMemoryGame', () => {
  const WORDS = ['사과', '바나나', '포도', '딸기', '수박'];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function setup(overrides: Partial<Parameters<typeof useWordMemoryGame>[0]> = {}) {
    const onProgress = vi.fn();
    const onComplete = vi.fn();
    const utils = renderHook((props) => useWordMemoryGame(props), {
      initialProps: {
        words: WORDS,
        serverStartAt: Date.now(),
        onProgress,
        onComplete,
        ...overrides,
      },
    });
    return { ...utils, onProgress, onComplete };
  }

  it('초기 phase는 MEMORIZE', () => {
    const { result } = setup();
    expect(result.current.phase).toBe('MEMORIZE');
  });

  it('MEMORIZE 단계에서는 입력을 무시한다', () => {
    const { result, onProgress } = setup();

    act(() => {
      result.current.submitWord('사과');
    });

    expect(result.current.correctWords).toEqual([]);
    expect(onProgress).not.toHaveBeenCalled();
  });

  it('MEMORIZE_DURATION_MS 경과 후 INPUT으로 전환', () => {
    const { result } = setup();

    act(() => {
      vi.advanceTimersByTime(MEMORIZE_DURATION_MS + 100);
    });

    expect(result.current.phase).toBe('INPUT');
  });

  it('INPUT 단계에서 정답 제출 시 correctWords에 추가', () => {
    const { result } = setup();

    act(() => {
      vi.advanceTimersByTime(MEMORIZE_DURATION_MS + 100);
    });
    act(() => {
      result.current.submitWord('사과');
    });

    expect(result.current.correctWords).toEqual(['사과']);
    expect(result.current.feedback).toEqual({ kind: 'correct', word: '사과' });
  });

  it('정답 정규화: 공백·대문자 무시', () => {
    const { result } = setup({ words: ['Apple', '바나나'] });

    act(() => {
      vi.advanceTimersByTime(MEMORIZE_DURATION_MS + 100);
    });
    act(() => {
      result.current.submitWord('  APPLE  ');
    });

    expect(result.current.correctWords).toEqual(['apple']);
  });

  it('오답은 wrong 피드백, correctWords 변동 없음', () => {
    const { result } = setup();

    act(() => {
      vi.advanceTimersByTime(MEMORIZE_DURATION_MS + 100);
    });
    act(() => {
      result.current.submitWord('없는단어');
    });

    expect(result.current.correctWords).toEqual([]);
    expect(result.current.feedback).toEqual({ kind: 'wrong', word: '없는단어' });
  });

  it('중복 제출은 duplicate 피드백, 점수 증가 없음', () => {
    const { result } = setup();

    act(() => {
      vi.advanceTimersByTime(MEMORIZE_DURATION_MS + 100);
    });
    act(() => {
      result.current.submitWord('사과');
    });
    act(() => {
      result.current.submitWord('사과');
    });

    expect(result.current.correctWords).toEqual(['사과']);
    expect(result.current.feedback).toEqual({ kind: 'duplicate', word: '사과' });
  });

  it('피드백은 800ms 후 자동 소멸', () => {
    const { result } = setup();

    act(() => {
      vi.advanceTimersByTime(MEMORIZE_DURATION_MS + 100);
    });
    act(() => {
      result.current.submitWord('사과');
    });

    expect(result.current.feedback).not.toBeNull();

    act(() => {
      vi.advanceTimersByTime(800);
    });

    expect(result.current.feedback).toBeNull();
  });

  it('onProgress는 throttle(200ms) 적용 — 첫 호출 즉시, 이후 trailing', () => {
    const { result, onProgress } = setup();

    act(() => {
      vi.advanceTimersByTime(MEMORIZE_DURATION_MS + 100);
    });

    // 1번째 정답: 즉시 발화
    act(() => {
      result.current.submitWord('사과');
    });
    expect(onProgress).toHaveBeenCalledTimes(1);
    expect(onProgress).toHaveBeenLastCalledWith(1);

    // 50ms 후 2번째 정답: throttle window 내 → 펜딩
    act(() => {
      vi.advanceTimersByTime(50);
      result.current.submitWord('바나나');
    });
    expect(onProgress).toHaveBeenCalledTimes(1); // 아직 추가 호출 없음

    // throttle window 끝 → trailing edge 발화
    act(() => {
      vi.advanceTimersByTime(PROGRESS_THROTTLE_MS);
    });
    expect(onProgress).toHaveBeenCalledTimes(2);
    expect(onProgress).toHaveBeenLastCalledWith(2);
  });

  it('전체 게임 시간 경과 시 phase=DONE 전환 + onComplete 1회 호출', () => {
    const { result, onComplete } = setup();

    act(() => {
      vi.advanceTimersByTime(MEMORIZE_DURATION_MS + INPUT_DURATION_MS + 200);
    });

    expect(result.current.phase).toBe('DONE');
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith({
      score: 0,
      detail: '0개 단어 정답',
    });
  });

  it('onComplete의 score는 정답 개수를 정확히 반영', () => {
    const { result, onComplete } = setup();

    act(() => {
      vi.advanceTimersByTime(MEMORIZE_DURATION_MS + 100);
    });
    act(() => {
      result.current.submitWord('사과');
      result.current.submitWord('바나나');
      result.current.submitWord('포도');
    });
    act(() => {
      vi.advanceTimersByTime(INPUT_DURATION_MS + 100);
    });

    expect(onComplete).toHaveBeenCalledWith({
      score: 3,
      detail: '3개 단어 정답',
    });
  });

  it('DONE 진입 후 추가 시간 흘러도 onComplete는 단 1회', () => {
    const { onComplete } = setup();

    act(() => {
      vi.advanceTimersByTime(MEMORIZE_DURATION_MS + INPUT_DURATION_MS + 200);
    });
    act(() => {
      vi.advanceTimersByTime(10_000);
    });

    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('remainingMs는 단계별로 올바르게 계산됨', () => {
    const { result } = setup();

    expect(result.current.remainingMs).toBeLessThanOrEqual(MEMORIZE_DURATION_MS);
    expect(result.current.remainingMs).toBeGreaterThan(MEMORIZE_DURATION_MS - 200);

    act(() => {
      vi.advanceTimersByTime(MEMORIZE_DURATION_MS + 100);
    });

    // INPUT 단계: 남은 시간은 INPUT_DURATION_MS 근처
    expect(result.current.remainingMs).toBeLessThanOrEqual(INPUT_DURATION_MS);
  });
});

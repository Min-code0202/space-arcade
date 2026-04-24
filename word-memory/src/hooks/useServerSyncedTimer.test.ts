import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useServerSyncedTimer } from './useServerSyncedTimer';

/**
 * RAF 기반 타이머 테스트.
 * vitest의 fakeTimers가 requestAnimationFrame도 모킹하므로
 * vi.advanceTimersByTime으로 시간 진행을 시뮬레이션할 수 있다.
 */
describe('useServerSyncedTimer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('serverStartAt이 현재 시각이면 초기 elapsedMs는 0에 가깝다', () => {
    const start = Date.now();
    const { result } = renderHook(() => useServerSyncedTimer(start, 90_000));
    expect(result.current).toBeLessThan(50);
  });

  it('serverStartAt이 미래면 elapsedMs는 0으로 머물다 시각 도달 후 진행', () => {
    const future = Date.now() + 5_000;
    const { result } = renderHook(() => useServerSyncedTimer(future, 90_000));

    expect(result.current).toBe(0);

    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    // 아직 시작 전 → 0
    expect(result.current).toBe(0);

    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    // 시작 시각 지남 → 양수
    expect(result.current).toBeGreaterThan(0);
  });

  it('totalDurationMs를 넘으면 totalDurationMs로 클램프된다', () => {
    const start = Date.now();
    const { result } = renderHook(() => useServerSyncedTimer(start, 10_000));

    act(() => {
      vi.advanceTimersByTime(15_000);
    });

    expect(result.current).toBe(10_000);
  });

  it('시간이 흐르면 elapsedMs가 단조 증가한다', () => {
    const start = Date.now();
    const { result } = renderHook(() => useServerSyncedTimer(start, 90_000));

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    const t1 = result.current;

    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    const t2 = result.current;

    expect(t2).toBeGreaterThan(t1);
  });
});

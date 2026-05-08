import { useEffect, useRef, useState } from 'react';

/**
 * useServerSyncedTimer
 *
 * 서버 기준 시작 시각으로부터 경과 시간을 RAF 루프로 계산한다.
 *
 * [왜 setInterval이 아닌가]
 *   - 브라우저는 백그라운드 탭의 setInterval을 1초 이상으로 throttle 시킨다.
 *   - 100명 대전에서 누군가 탭을 잠깐 내렸다 돌아오면 타이머가 "밀려" 있다.
 *   - performance.now()는 monotonic clock이라 throttle 영향을 안 받고,
 *     매 프레임 실제 경과 시간을 재계산하므로 복귀 즉시 "현재 시각"으로 보정된다.
 *
 * [getServerTime]
 *   - 외부에서 BE serverNow 기반 보정된 wall-clock 함수 주입.
 *   - 미지정 시 Date.now()로 fallback (FE 시계 그대로 사용 — 단일 클라 모드).
 *
 * @param serverStartAt 서버 기준 게임 시작 시각 (ms)
 * @param totalDurationMs 전체 게임 시간 (암기 30s + 입력 60s = 90_000)
 * @param getServerTime 선택. BE 시각 추정 함수 (useServerClock에서 받아옴).
 * @returns elapsedMs - 게임 시작 후 경과한 ms
 */
export function useServerSyncedTimer(
  serverStartAt: number,
  totalDurationMs: number,
  getServerTime?: () => number,
): number {
  const [elapsedMs, setElapsedMs] = useState(0);
  const rafIdRef = useRef<number | null>(null);
  const getServerTimeRef = useRef<() => number>(getServerTime ?? Date.now);
  getServerTimeRef.current = getServerTime ?? Date.now;

  useEffect(() => {
    const tick = () => {
      const now = getServerTimeRef.current();
      const elapsed = Math.max(0, now - serverStartAt);

      // 전체 duration 초과 시 더 이상 업데이트 불필요
      if (elapsed >= totalDurationMs) {
        setElapsedMs(totalDurationMs);
        return;
      }

      setElapsedMs(elapsed);
      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, [serverStartAt, totalDurationMs]);

  return elapsedMs;
}
import { useEffect, useRef } from 'react';

/**
 * 게임 루프를 React 라이프사이클에 맞춰 관리.
 *
 * [책임]
 * - 마운트 시 루프 시작, 언마운트 시 정지.
 * - deltaTime(초)을 계산해서 callback에 넘겨줌.
 * - running=false면 루프 일시정지.
 *
 * [백그라운드 탭 대응]
 *   브라우저는 hidden 탭의 requestAnimationFrame을 거의 멈춘다.
 *   멀티플레이 게임에서 "다른 탭 갔다 오니 내 시간만 멈춰있더라" 문제 발생.
 *   → visibility 변경 감지하여 hidden 시 setInterval(100ms)로 fallback.
 *      setInterval도 백그라운드에선 ~1초로 throttle되지만 RAF가 아예 안 도는
 *      것보단 훨씬 낫다. 콜백 측에서 큰 dt를 substep으로 쪼개면 정확도 보존.
 *
 * [왜 콜백을 ref로 보관]
 *   콜백이 매 렌더마다 새 함수가 되더라도 루프는 재시작되지 않아야 한다.
 *   effect deps에 callback을 넣으면 매 렌더마다 루프가 끊기고 다시 생성됨.
 */
export function useGameLoop(
  callback: (deltaTimeSec: number) => void,
  running: boolean,
): void {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    if (!running) return;

    let rafId: number | null = null;
    let intervalId: number | null = null;
    let lastTime: number | null = null;

    const tick = (now: number): void => {
      const dtSec = lastTime === null ? 0 : (now - lastTime) / 1000;
      lastTime = now;
      callbackRef.current(dtSec);
    };

    const rafLoop = (now: number): void => {
      tick(now);
      rafId = requestAnimationFrame(rafLoop);
    };

    const intervalLoop = (): void => {
      tick(performance.now());
    };

    const startRaf = (): void => {
      if (rafId !== null) return;
      lastTime = null; // 첫 프레임에서 dt 점프 방지
      rafId = requestAnimationFrame(rafLoop);
    };

    const stopRaf = (): void => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const startInterval = (): void => {
      if (intervalId !== null) return;
      // 100ms 의도지만 백그라운드에선 브라우저가 ~1초로 throttle.
      // 그래도 RAF 정지보단 시간 진행이 보장되어 멀티플레이 동기화에 유리.
      intervalId = window.setInterval(intervalLoop, 100);
    };

    const stopInterval = (): void => {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibilityChange = (): void => {
      if (document.hidden) {
        stopRaf();
        startInterval();
      } else {
        stopInterval();
        startRaf();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    // 초기 시작 (현재 visibility에 맞춰)
    if (document.hidden) {
      startInterval();
    } else {
      startRaf();
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopRaf();
      stopInterval();
    };
  }, [running]);
}

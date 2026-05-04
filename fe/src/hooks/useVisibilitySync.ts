import { useEffect } from "react";

/**
 * 백그라운드 탭에서 돌아왔을 때 게임 상태를 wall-clock 기준으로 catch-up 시키는 공통 훅.
 *
 * 배경:
 *   - 브라우저는 백그라운드 탭에서 `requestAnimationFrame`을 완전히 정지하고,
 *     `setInterval`/`setTimeout`도 약 1Hz로 throttle한다.
 *   - 따라서 게임 루프(rAF)나 카운트다운 타이머가 백그라운드 동안 진행되지 않다가,
 *     사용자가 탭으로 돌아왔을 때 시간을 잃어버린 채로 재개되는 문제가 발생한다.
 *   - 이 훅은 `visibilitychange` 이벤트를 구독하여 탭이 다시 활성화될 때마다
 *     사용자에게 받은 콜백을 호출해 엔진/상태를 wall-clock 기준으로 동기화한다.
 *
 * 사용 패턴:
 * ```ts
 * useVisibilitySync(() => {
 *   const expectedElapsedMs = Date.now() - gameStartedAtAbsolute;
 *   if (expectedElapsedMs > 0) engineRef.current?.catchUpElapsed(expectedElapsedMs);
 * });
 * ```
 *
 * @param onResume 탭이 visible 상태로 돌아왔을 때 호출되는 콜백.
 * @param enabled  false이면 리스너를 등록하지 않는다. 기본 true.
 */
export function useVisibilitySync(
  onResume: () => void,
  enabled: boolean = true,
): void {
  useEffect(() => {
    if (!enabled) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      onResume();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [onResume, enabled]);
}

import { useEffect, useRef } from "react";

/**
 * setTimeout과 동등하지만 두 가지 보호 추가:
 *   1. wall-clock 기반 — 탭이 백그라운드로 넘어가도 실제 흐른 시간 기준으로 발화 시점 계산
 *   2. visibilitychange 감지 — 탭 돌아왔을 때 throttled setTimeout이 아직 안 터졌어도 즉시 재계산
 *
 * 백그라운드 탭에서는 setTimeout이 1초 단위로 클램핑되거나 지연 발화되어
 * 슬롯/포탈 같은 짧은 애니메이션이 한참 늦게 onComplete 호출되는 문제 차단.
 *
 * cb는 ref로 안정화 — 매 렌더마다 새 함수여도 effect 재생성 안 함.
 */
export function useVisibilityAwareTimeout(
  cb: (() => void) | null | undefined,
  durationMs: number,
) {
  const cbRef = useRef(cb);
  cbRef.current = cb;

  useEffect(() => {
    // cb가 첫 프레임에 아직 없더라도 타이머는 걸어 둔다 — 발화 시점에 cbRef.current?.() 로 호출.
    // (안 그러면 WebGL/포탈 등에서 onComplete 누락 시 영구 정체)
    let fired = false;
    const startedAt = performance.now();
    let timeoutId = window.setTimeout(tryFire, durationMs);

    function tryFire() {
      if (fired) return;
      const elapsed = performance.now() - startedAt;
      const remaining = durationMs - elapsed;
      if (remaining <= 0) {
        fired = true;
        cbRef.current?.();
        return;
      }
      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(tryFire, remaining);
    }

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        // 탭 복귀 시 throttled setTimeout이 늦게 발화하는 것을 보완.
        tryFire();
      }
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.clearTimeout(timeoutId);
    };
  }, [durationMs]);
}

import { useEffect, useRef, useState } from "react";

type UsePhaseCountdownParams = {
  enabled: boolean;
  seconds: number;
  onComplete: () => void;
};

/**
 * Phase별 카운트다운 훅.
 *
 * 백그라운드 탭에서 `setInterval`이 ~1Hz로 throttle되는 문제를 피하기 위해
 * 카운트다운을 wall-clock(`Date.now()`) 기준으로 매 tick마다 재계산한다.
 * - 탭을 떠난 동안 흐른 시간도 정확히 반영되어 visible 복귀 시 즉시 보정된다.
 * - `safety setTimeout`도 백그라운드 동안 충분히 늦게 발화하더라도, wall-clock
 *   비교로 이미 0초가 된 상태로 표시되어 onComplete는 정확한 시점에 1회 발화한다.
 */
export function usePhaseCountdown({ enabled, seconds, onComplete }: UsePhaseCountdownParams): number {
  const [remaining, setRemaining] = useState(seconds);
  const onCompleteRef = useRef(onComplete);
  const firedRef = useRef(false);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  // Wall-clock 기반 카운트다운: tick에서 매번 (endsAt - now)를 재계산.
  useEffect(() => {
    if (!enabled) {
      firedRef.current = false;
      setRemaining(seconds);
      return;
    }

    firedRef.current = false;
    setRemaining(seconds);

    const startedAt = Date.now();
    const endsAt = startedAt + seconds * 1000;

    const computeRemaining = () => {
      const remainingMs = endsAt - Date.now();
      return Math.max(0, Math.ceil(remainingMs / 1000));
    };

    // 즉시 한 번 갱신 — visible 복귀나 enabled 토글 직후 표시 정확도 보장.
    setRemaining(computeRemaining());

    // 250ms 주기 tick: 백그라운드 throttle(1Hz)에 영향받아도 wall-clock 재계산이라
    // 표시값은 항상 정확. 작은 오차는 ceil로 보정.
    const intervalId = window.setInterval(() => {
      const next = computeRemaining();
      setRemaining(next);
      if (next <= 0) {
        window.clearInterval(intervalId);
      }
    }, 250);

    // visibilitychange 시 즉시 다시 계산해서 화면 갱신 지연 최소화.
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      setRemaining(computeRemaining());
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    // 안전망: 카운트다운 종료 시각 + 작은 여유 후 0으로 강제.
    // setTimeout 자체는 백그라운드에서 throttle될 수 있지만,
    // tick의 wall-clock 재계산이 먼저 0으로 만들어 두므로 onComplete는 정시 발화.
    const safetyId = window.setTimeout(() => {
      setRemaining(0);
    }, seconds * 1000 + 120);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(safetyId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [enabled, seconds]);

  // remaining이 0에 도달하면 onComplete를 정확히 1회 발화.
  useEffect(() => {
    if (!enabled) return;
    if (remaining > 0) return;
    if (firedRef.current) return;
    firedRef.current = true;
    onCompleteRef.current();
  }, [enabled, remaining]);

  return remaining;
}

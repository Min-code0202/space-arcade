import { useEffect, useRef, useState } from "react";

type UsePhaseCountdownParams = {
  enabled: boolean;
  seconds: number;
  onComplete: () => void;
};

export function usePhaseCountdown({ enabled, seconds, onComplete }: UsePhaseCountdownParams): number {
  const [remaining, setRemaining] = useState(seconds);
  const onCompleteRef = useRef(onComplete);
  const firedRef = useRef(false);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (!enabled) {
      firedRef.current = false;
      return;
    }

    setRemaining(seconds);
    firedRef.current = false;

    const fireOnce = () => {
      if (firedRef.current) return;
      firedRef.current = true;
      onCompleteRef.current();
    };

    const intervalId = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          fireOnce();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    // Safety: always fire onComplete after full duration, even if interval misses.
    const safetyId = window.setTimeout(() => {
      setRemaining(0);
      fireOnce();
    }, seconds * 1000 + 120);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(safetyId);
    };
  }, [enabled, seconds]);

  return remaining;
}

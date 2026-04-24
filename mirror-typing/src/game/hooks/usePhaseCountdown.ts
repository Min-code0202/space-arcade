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

    const timer = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          if (!firedRef.current) {
            firedRef.current = true;
            onCompleteRef.current();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [enabled, seconds]);

  return remaining;
}

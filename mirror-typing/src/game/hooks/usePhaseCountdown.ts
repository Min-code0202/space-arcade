import { useEffect, useState } from "react";

type UsePhaseCountdownParams = {
  enabled: boolean;
  seconds: number;
  onComplete: () => void;
};

export function usePhaseCountdown({ enabled, seconds, onComplete }: UsePhaseCountdownParams): number {
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    if (!enabled) return;

    setRemaining(seconds);

    const timer = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          onComplete();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [enabled, seconds, onComplete]);

  return remaining;
}

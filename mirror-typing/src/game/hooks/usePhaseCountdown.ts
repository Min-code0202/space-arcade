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

  // Pure tick loop: never triggers foreign setState inside the updater.
  useEffect(() => {
    if (!enabled) {
      firedRef.current = false;
      setRemaining(seconds);
      return;
    }

    firedRef.current = false;
    setRemaining(seconds);

    const intervalId = window.setInterval(() => {
      setRemaining((prev) => (prev <= 0 ? 0 : prev - 1));
    }, 1000);

    const safetyId = window.setTimeout(() => {
      setRemaining(0);
    }, seconds * 1000 + 120);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(safetyId);
    };
  }, [enabled, seconds]);

  // Fire onComplete exactly once when countdown reaches 0, outside any state updater.
  useEffect(() => {
    if (!enabled) return;
    if (remaining > 0) return;
    if (firedRef.current) return;
    firedRef.current = true;
    // eslint-disable-next-line no-console
    console.log("[countdown] reached 0, firing onComplete");
    onCompleteRef.current();
  }, [enabled, remaining]);

  return remaining;
}

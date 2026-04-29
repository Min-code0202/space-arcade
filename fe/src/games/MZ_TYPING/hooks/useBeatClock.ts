import { useEffect, useRef, useState } from "react";

/** 레이브 동기화 기준 BPM (킥·비주얼 공통) */
export const RAVE_BPM = 140;
export const MS_PER_BEAT = 60000 / RAVE_BPM;

/**
 * 서버 라운드 앵커(scheduledStartAt) 기준 경과 시간으로 비트 위상 0~1 계산.
 */
export function useBeatPhase(
  serverNowMs: () => number,
  scheduledStartAt: number,
  active: boolean,
): number {
  const [phase, setPhase] = useState(0);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (!active) {
      setPhase(0);
      cancelAnimationFrame(rafRef.current);
      return;
    }

    const tick = () => {
      const elapsed = Math.max(0, serverNowMs() - scheduledStartAt);
      const p = (elapsed % MS_PER_BEAT) / MS_PER_BEAT;
      setPhase(p);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [serverNowMs, scheduledStartAt, active]);

  return phase;
}

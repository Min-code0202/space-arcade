import { useEffect, useRef, useState } from "react";

/** 클럽 동기 BPM — 비트·1마디·모션 공통 앵커 */
export const RAVE_BPM = 140;
export const MS_PER_BEAT = 60000 / RAVE_BPM;
/** 4박 = 1마디 (1.71428571429s @ 140 BPM) — 모든 루프 모션은 이 주기의 정수배 */
export const MS_PER_MEASURE = 4 * MS_PER_BEAT;
export const MEASURE_SEC = MS_PER_MEASURE / 1000;

/**
 * anchorMs 이후 경과 기준, 한 박(4분음표) 안에서의 위상 0~1.
 */
export function useBeatPhase(
  serverNowMs: () => number,
  anchorMs: number,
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
      const elapsed = Math.max(0, serverNowMs() - anchorMs);
      const p = (elapsed % MS_PER_BEAT) / MS_PER_BEAT;
      setPhase(p);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [serverNowMs, anchorMs, active]);

  return phase;
}

/** anchor 이후 정수 박이 바뀔 때마다 콜백 (킥·스트로브 등) */
export function useKickOnBeat(
  serverNowMs: () => number,
  anchorMs: number,
  active: boolean,
  onKick: () => void,
) {
  const lastBeat = useRef(-1);
  const onKickRef = useRef(onKick);
  onKickRef.current = onKick;

  useEffect(() => {
    lastBeat.current = -1;
    if (!active) return;

    const id = window.setInterval(() => {
      if (serverNowMs() < anchorMs) return;
      const elapsed = serverNowMs() - anchorMs;
      const beat = Math.floor(elapsed / MS_PER_BEAT);
      if (beat > lastBeat.current) {
        lastBeat.current = beat;
        onKickRef.current();
      }
    }, 24);

    return () => window.clearInterval(id);
  }, [active, anchorMs, serverNowMs]);
}

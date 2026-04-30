import { useCallback, useEffect, useRef } from "react";
import { MS_PER_BEAT } from "./useBeatClock";

/**
 * Web Audio: 140 BPM 킥(정박) + 하이햇(반박) + 타격 피드백.
 */
export function useRaveAudio(
  serverNowMs: () => number,
  scheduledStartAt: number,
  active: boolean,
) {
  const ctxRef = useRef<AudioContext | null>(null);
  const lastHalfIdxRef = useRef(-1);
  const syncedRef = useRef(false);

  const getCtx = useCallback(() => {
    if (!ctxRef.current) {
      ctxRef.current = new AudioContext();
    }
    return ctxRef.current;
  }, []);

  const resume = useCallback(async () => {
    const ctx = getCtx();
    if (ctx.state === "suspended") await ctx.resume();
  }, [getCtx]);

  const playKick = useCallback(
    (time?: number) => {
      const ctx = getCtx();
      const t = time ?? ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(52, t);
      osc.frequency.exponentialRampToValueAtTime(28, t + 0.08);
      gain.gain.setValueAtTime(0.42, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.15);
    },
    [getCtx],
  );

  const playHat = useCallback(
    (time?: number) => {
      const ctx = getCtx();
      const t = time ?? ctx.currentTime;
      const buf = ctx.createBuffer(
        1,
        Math.ceil(ctx.sampleRate * 0.04),
        ctx.sampleRate,
      );
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.35));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.05);
    },
    [getCtx],
  );

  const playHitCorrect = useCallback(() => {
    void resume();
    const ctx = getCtx();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.exponentialRampToValueAtTime(1320, t + 0.03);
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.07);
  }, [getCtx, resume]);

  const playHitWrong = useCallback(() => {
    void resume();
    const ctx = getCtx();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.linearRampToValueAtTime(55, t + 0.08);
    gain.gain.setValueAtTime(0.055, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.13);
  }, [getCtx, resume]);

  useEffect(() => {
    lastHalfIdxRef.current = -1;
    syncedRef.current = false;
    if (!active) {
      return;
    }

    const id = setInterval(() => {
      const elapsed = Math.max(0, serverNowMs() - scheduledStartAt);
      const halfIdx = Math.floor(elapsed / (MS_PER_BEAT / 2));
      if (!syncedRef.current) {
        syncedRef.current = true;
        lastHalfIdxRef.current = halfIdx;
        return;
      }
      if (halfIdx <= lastHalfIdxRef.current) return;
      lastHalfIdxRef.current = halfIdx;

      void resume().then(() => {
        const ctx = getCtx();
        const t = ctx.currentTime + 0.015;
        if (halfIdx % 2 === 0) playKick(t);
        else playHat(t);
      });
    }, 35);

    return () => clearInterval(id);
  }, [active, serverNowMs, scheduledStartAt, getCtx, playHat, playKick, resume]);

  return {
    resume,
    playHitCorrect,
    playHitWrong,
    msPerBeat: MS_PER_BEAT,
  };
}

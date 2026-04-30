import { useCallback, useEffect, useRef } from "react";
import { MS_PER_BEAT } from "./useBeatClock";

/**
 * 앵커 시각 이후 140 BPM 킥/하이햇 + 이펙트 샘플.
 * `musicActive`가 true이고 현재 시각 ≥ anchorMs 일 때만 박자 루프.
 */
export function useRaveAudio(
  serverNowMs: () => number,
  anchorMs: number,
  musicActive: boolean,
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

  /** 정타 한 글자 — 짧은 하이햇 클릭 */
  const playHiHatClick = useCallback(() => {
    void resume();
    const ctx = getCtx();
    const t = ctx.currentTime;
    const buf = ctx.createBuffer(
      1,
      Math.ceil(ctx.sampleRate * 0.022),
      ctx.sampleRate,
    );
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.28));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.07, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.022);
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.03);
  }, [getCtx, resume]);

  /** 단어 완성 — 스네어 + 신스 (콤보 높을수록 피치 업) */
  const playWordComplete = useCallback(
    (comboAfter: number) => {
      void resume();
      const ctx = getCtx();
      const t = ctx.currentTime;
      const f0 = 180 + Math.min(18, comboAfter) * 28;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.35, t + 0.09);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.12);

      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(f0 * 2.2, t);
      osc2.frequency.exponentialRampToValueAtTime(f0 * 0.5, t + 0.07);
      g2.gain.setValueAtTime(0.06, t);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc2.connect(g2);
      g2.connect(ctx.destination);
      osc2.start(t);
      osc2.stop(t + 0.09);
    },
    [getCtx, resume],
  );

  /** 오타 — 저음 부저 */
  const playBuzzer = useCallback(() => {
    void resume();
    const ctx = getCtx();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(95, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.22);
  }, [getCtx, resume]);

  useEffect(() => {
    lastHalfIdxRef.current = -1;
    syncedRef.current = false;
    if (!musicActive) return;

    const id = window.setInterval(() => {
      if (serverNowMs() < anchorMs) return;
      const elapsed = serverNowMs() - anchorMs;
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
        const t = ctx.currentTime + 0.012;
        if (halfIdx % 2 === 0) playKick(t);
        else playHat(t);
      });
    }, 32);

    return () => window.clearInterval(id);
  }, [musicActive, serverNowMs, anchorMs, getCtx, playHat, playKick, resume]);

  return {
    resume,
    playHiHatClick,
    playWordComplete,
    playBuzzer,
    msPerBeat: MS_PER_BEAT,
  };
}

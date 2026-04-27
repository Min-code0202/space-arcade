import { useState, useEffect, useRef, useCallback } from 'react';

// ── missCount 증가 감지 → 붉은 flash + comboBreak 플래그 ────
// HUD 가 comboBreak 을 TopBar.pulse 에, hitFlash 을 HitFlash 오버레이에 전달
export function useHitFeedback(missCount) {
  const [comboBreak, setComboBreak] = useState(false);
  const [hitFlash,   setHitFlash]   = useState(false);
  const breakRef    = useRef(null);
  const flashRef    = useRef(null);
  const prevMissRef = useRef(missCount);

  const trigger = useCallback(() => {
    setHitFlash(true);
    setComboBreak(true);
    clearTimeout(flashRef.current);
    clearTimeout(breakRef.current);
    flashRef.current = setTimeout(() => setHitFlash(false),  550);
    breakRef.current = setTimeout(() => setComboBreak(false), 700);
  }, []);

  useEffect(() => {
    if (missCount > prevMissRef.current) trigger();
    prevMissRef.current = missCount;
  }, [missCount, trigger]);

  return { comboBreak, hitFlash };
}

import { useState, useCallback } from 'react';

// 이 게임은 스코어 어택 미니게임 — 탈락 경로 없음.
// 따라서 timeOver/victoryReason 같은 "실패" 상태는 존재하지 않음.
const INIT = {
  elapsedMs:      0,
  combo:          0,
  coinScore:      0,
  missCount:      0,
  closeCallCount: 0,
  phase:          'JAZZ',
  phaseChanged:   null,
  phaseUpcoming:  null,        // { name, inMs } | null
  paused:         false,
  milestoneEvent: null,        // { combo, bonus, label, tick } | null
  finaleActive:   false,       // 마지막 2.5초 피날레 (마지막 구간 연출)
  victoryActive:  false,       // _finish 직후 ~1.0s — "✦ 셋 종료 ✦" 전환
  dashCooldown:   0,
  dashMax:        2.8,
  boosting:       false,
  phaseClearEvent:null,        // { phase, bonus, tick }
  countdown:      { active: false, label: '', timer: 0 },
};

export function useGameState() {
  const [state, setState] = useState(INIT);

  const onStateChange = useCallback((next) => {
    setState((prev) => ({ ...prev, ...next }));
  }, []);

  const reset = useCallback(() => setState(INIT), []);

  return { state, onStateChange, reset };
}

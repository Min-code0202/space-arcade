import { useState, useCallback } from 'react';

// 연속 미니게임 모듈 — 60초 내 GOAL 도달이 목표
// cleared (완주) vs timeout (미완주) 는 진짜 구분 (super-hexa 와 다름)
// 단 "탈락/즉사" 는 없음 — 맞아도 1초 무적 + 콤보 리셋만
const INITIAL_STATE = {
  elapsedMs:        0,
  combo:            0,
  coinScore:        0,
  missCount:        0,
  phase:            'NORMAL',
  phaseChanged:     null,
  victoryActive:    false,
  victoryReason:    null,
  milestoneEvent:   null,       // { combo, bonus, label, tick }
  phaseClearEvent:  null,       // { phase, bonus, tick }
  paused:           false,
  countdown:        { active: true, label: '3', timer: 3 },
};

export function useGameState() {
  const [state, setState] = useState(INITIAL_STATE);

  const onStateChange = useCallback((next) => {
    setState(prev => ({ ...prev, ...next }));   // merge — engine 이 부분 업데이트 가능
  }, []);

  const reset = useCallback(() => setState(INITIAL_STATE), []);

  return { state, onStateChange, reset };
}

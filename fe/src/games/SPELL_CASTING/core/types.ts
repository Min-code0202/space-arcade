/**
 * SPELL_CASTING (마법 영창) 게임 타입.
 *
 * 메커니즘 요약: 화면에 룬(D/F/J/K) 시퀀스가 표시되면 순서대로 입력.
 * 시퀀스 한 개를 다 맞히면 마법이 발사되고, 다음 시퀀스가 더 길어진다.
 * 틀려도 게임아웃 X — 콤보만 1로 리셋되고 그 자리에서 정답 키만 받아들임.
 */

export type RuneKey = 'D' | 'F' | 'J' | 'K';

export type GamePhase = 'TUTORIAL' | 'COUNTDOWN' | 'PLAYING' | 'ENDED';

export interface SequenceSpec {
  /** 시드 기준 0번째부터 단조 증가하는 인덱스. 길이 곡선 계산에 쓰임. */
  index: number;
  length: number;
  runes: RuneKey[];
}

export interface CurrentSequenceState {
  spec: SequenceSpec;
  /** 다음에 입력해야 할 룬의 인덱스 (0 ~ length). length면 완성. */
  cursor: number;
}

export interface GameSnapshot {
  phase: GamePhase;
  /** TUTORIAL 단계에서 남은 시간(초). 다른 phase에선 0. */
  tutorialRemainingSec: number;
  /** COUNTDOWN 단계에서 표시할 수: 3 → 2 → 1 → 0(=시작). 다른 phase에선 0. */
  countdownNumber: number;
  /** PLAYING 단계의 남은 시간(초). 다른 phase에선 ROUND_DURATION_SEC. */
  remainingSec: number;
  currentSequence: CurrentSequenceState | null;
  /** 다음에 풀게 될 시퀀스들의 미리보기. 길이는 SEQUENCE_PREVIEW_COUNT. */
  upcomingSequences: SequenceSpec[];
  combo: number;
  multiplier: number;
  score: number;
  totalCompletedSequences: number;
  maxCombo: number;
  /** 미스 패널티 lockout 남은 시간(초). 0이면 정상 입력 가능. */
  missLockoutSec: number;
}

export type GameEvent =
  /**
   * isFinal: 이 룬이 시퀀스를 완성시키는 경우 true. 직후 sequence-completed 이벤트가
   * 같은 tick에서 발화되므로, 같은 키 입력에 대해 이중 SFX를 피하고 싶으면 이 플래그로 분기.
   */
  | {
      type: 'rune-correct';
      rune: RuneKey;
      combo: number;
      multiplier: number;
      isFinal: boolean;
    }
  | { type: 'rune-wrong'; expected: RuneKey; actual: RuneKey }
  | { type: 'sequence-completed'; spec: SequenceSpec; multiplier: number }
  | { type: 'round-ended'; finalScore: number };

export interface GameResult {
  score: number;
  /** "N시퀀스 완료 / 최대 X콤보" 처럼 사람이 읽는 한 줄 요약. */
  detail: string;
  totalCompletedSequences: number;
  maxCombo: number;
}

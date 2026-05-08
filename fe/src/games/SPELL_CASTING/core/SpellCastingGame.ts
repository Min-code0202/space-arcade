import {
  COUNTDOWN_START,
  MISS_LOCKOUT_SEC,
  ROUND_DURATION_SEC,
  SEQUENCE_PREVIEW_COUNT,
  TUTORIAL_DURATION_SEC,
} from './constants';
import { SequenceGenerator } from './SequenceGenerator';
import { ComboSystem } from './systems/ComboSystem';
import { RuneInputSystem } from './systems/InputSystem';
import { ScoreSystem } from './systems/ScoreSystem';
import type {
  CurrentSequenceState,
  GameEvent,
  GamePhase,
  GameResult,
  GameSnapshot,
  RuneKey,
  SequenceSpec,
} from './types';

export interface SpellCastingOptions {
  /**
   * 결정론적 시퀀스용 시드. 미지정 시 Date.now() (싱글 dev 모드).
   * 멀티플레이에서는 서버가 모든 클라에 동일한 값을 내려준다.
   */
  seed?: number;
  onResult?: (result: GameResult) => void;
  onEvent?: (event: GameEvent) => void;
  /** Window 외 영역 (테스트용) — 기본 window. */
  inputTarget?: Window & typeof globalThis;
}

/**
 * 마법 영창 게임 코어. 상태머신 + 시스템 조율.
 *
 * [라이프사이클]
 *   const game = new SpellCastingGame({ seed, onResult, onEvent });
 *   // 생성 직후 TUTORIAL phase로 시작 — 외부에서 별도 start 호출 불필요.
 *   // 매 프레임:
 *   game.tick(dt);
 *   const snap = game.getSnapshot();
 *   // 종료 시:
 *   game.dispose();
 *
 * [상태 전이]
 *   TUTORIAL(생성 직후) → COUNTDOWN(튜토리얼 끝) → PLAYING(카운트 0)
 *   → ENDED(타임아웃 또는 명시 종료)
 *
 * [틀림 처리 정책 — 사용자 확정]
 *   틀린 키가 들어오면 cursor 진행 X, 콤보만 0으로 리셋.
 *   정답 키가 들어와야 cursor가 1 증가. 게임아웃은 절대 X.
 */
export class SpellCastingGame {
  private readonly generator: SequenceGenerator;
  private readonly input: RuneInputSystem;
  private readonly combo = new ComboSystem();
  private readonly score = new ScoreSystem();

  private phase: GamePhase = 'TUTORIAL';
  private tutorialRemainingSec = TUTORIAL_DURATION_SEC;
  private countdownRemainingSec = COUNTDOWN_START;
  private elapsedPlayingSec = 0;
  /** 미스 패널티 lockout 남은 시간(초). 0보다 크면 모든 입력 무시. */
  private missLockoutSec = 0;

  private currentSequence: CurrentSequenceState | null = null;

  private readonly onResult?: (r: GameResult) => void;
  private readonly onEvent?: (e: GameEvent) => void;

  constructor(options: SpellCastingOptions = {}) {
    const seed = options.seed ?? Date.now();
    this.generator = new SequenceGenerator(seed);
    this.input = new RuneInputSystem(options.inputTarget);
    this.onResult = options.onResult;
    this.onEvent = options.onEvent;

    this.loadNextSequence();
  }

  /** 새로고침 재합류 시 score/combo/maxCombo를 외부에서 복원. */
  hydrateScore(
    score: number,
    completed: number,
    combo: number = 0,
    maxCombo: number = 0,
  ): void {
    this.score.hydrate(score, completed);
    if (combo > 0 || maxCombo > 0) this.combo.hydrate(combo, maxCombo);
  }

  /**
   * 매 프레임 호출. dt 는 초 단위.
   *
   * TUTORIAL: 시간 누적 후 0 이하가 되면 COUNTDOWN으로 전이.
   * COUNTDOWN: 시간 누적 후 0 이하가 되면 PLAYING으로 전이.
   * PLAYING: 입력 큐 처리 + 라운드 시간 누적, ROUND_DURATION_SEC 도달하면 ENDED.
   * ENDED: noop.
   */
  tick(dtSec: number): void {
    if (this.phase === 'ENDED') return;

    if (this.phase === 'TUTORIAL') {
      this.tutorialRemainingSec -= dtSec;
      if (this.tutorialRemainingSec <= 0) {
        this.phase = 'COUNTDOWN';
        this.tutorialRemainingSec = 0;
        this.countdownRemainingSec = COUNTDOWN_START;
      }
      // 튜토리얼 중 입력은 무시(큐만 비움)
      this.input.consumeEvents();
      return;
    }

    if (this.phase === 'COUNTDOWN') {
      this.countdownRemainingSec -= dtSec;
      if (this.countdownRemainingSec <= 0) {
        this.phase = 'PLAYING';
        this.countdownRemainingSec = 0;
      }
      // 카운트다운 중에도 입력은 무시(큐만 비움)
      this.input.consumeEvents();
      return;
    }

    // PLAYING
    this.elapsedPlayingSec += dtSec;

    // lockout 진행 — 큐에 들어온 입력은 비우되 처리하지 않는다 (키 매싱 방지)
    if (this.missLockoutSec > 0) {
      this.missLockoutSec = Math.max(0, this.missLockoutSec - dtSec);
      this.input.consumeEvents();
    } else {
      const events = this.input.consumeEvents();
      for (const rune of events) {
        this.processRune(rune);
        // 한 입력으로 lockout이 걸리면 그 프레임의 나머지 큐는 즉시 폐기
        if (this.missLockoutSec > 0) break;
      }
    }

    if (this.elapsedPlayingSec >= ROUND_DURATION_SEC) {
      this.endRound();
    }
  }

  /**
   * 외부(컴포넌트)에서 절대 wall-clock 기준으로 phase를 catch-up.
   * 늦게 mount된 클라이언트가 이 함수로 튜토리얼/카운트다운/PLAYING phase 진행도를 점프시켜
   * 모든 클라이언트가 동일 시각에 라운드 종료하도록 정렬.
   *
   * scheduledStartAtMs는 TUTORIAL phase 시작 시각 (= BE의 scheduledStartAt).
   * BE 입장에서는 같은 시각에 COUNTDOWN이 시작된다고 보지만, FE는 그 앞에 5초 튜토리얼을 둔다.
   */
  catchUpToScheduledStart(scheduledStartAtMs: number, getServerTime?: () => number): void {
    if (this.phase === 'ENDED') return;
    const now = getServerTime ? getServerTime() : Date.now();
    const elapsedSec = (now - scheduledStartAtMs) / 1000;
    if (elapsedSec <= 0) return;
    if (elapsedSec < TUTORIAL_DURATION_SEC) {
      // 튜토리얼 중간 진입
      this.phase = 'TUTORIAL';
      this.tutorialRemainingSec = Math.max(0, TUTORIAL_DURATION_SEC - elapsedSec);
      return;
    }
    const postTutorial = elapsedSec - TUTORIAL_DURATION_SEC;
    if (postTutorial < COUNTDOWN_START) {
      // 카운트다운 중간 진입
      this.phase = 'COUNTDOWN';
      this.tutorialRemainingSec = 0;
      this.countdownRemainingSec = Math.max(0, COUNTDOWN_START - postTutorial);
      return;
    }
    const playingElapsed = postTutorial - COUNTDOWN_START;
    if (playingElapsed < ROUND_DURATION_SEC) {
      // PLAYING 중간 진입
      this.phase = 'PLAYING';
      this.tutorialRemainingSec = 0;
      this.countdownRemainingSec = 0;
      this.elapsedPlayingSec = Math.max(this.elapsedPlayingSec, playingElapsed);
      return;
    }
    // 이미 종료 시각 지남 — 즉시 종료
    this.elapsedPlayingSec = ROUND_DURATION_SEC;
    this.endRound();
  }

  getSnapshot(): GameSnapshot {
    const remainingSec =
      this.phase === 'PLAYING'
        ? Math.max(0, ROUND_DURATION_SEC - this.elapsedPlayingSec)
        : ROUND_DURATION_SEC;

    return {
      phase: this.phase,
      tutorialRemainingSec:
        this.phase === 'TUTORIAL' ? Math.max(0, this.tutorialRemainingSec) : 0,
      countdownNumber:
        this.phase === 'COUNTDOWN' ? Math.ceil(this.countdownRemainingSec) : 0,
      remainingSec,
      currentSequence: this.currentSequence
        ? { spec: this.currentSequence.spec, cursor: this.currentSequence.cursor }
        : null,
      upcomingSequences: this.generator.peek(SEQUENCE_PREVIEW_COUNT),
      combo: this.combo.current(),
      multiplier: this.combo.multiplier(),
      score: this.score.current(),
      totalCompletedSequences: this.score.completed(),
      maxCombo: this.combo.max(),
      missLockoutSec: this.missLockoutSec,
    };
  }

  /** 외부에서 강제 종료 (예: STOMP END envelope 수신). 멱등. */
  forceEnd(): void {
    if (this.phase === 'ENDED') return;
    this.endRound();
  }

  dispose(): void {
    this.input.dispose();
  }

  // ============================================================
  //  내부
  // ============================================================

  private loadNextSequence(): void {
    const spec: SequenceSpec = this.generator.next();
    this.currentSequence = { spec, cursor: 0 };
  }

  private processRune(rune: RuneKey): void {
    if (!this.currentSequence) return;
    const expected = this.currentSequence.spec.runes[this.currentSequence.cursor];
    if (rune === expected) {
      this.combo.hit();
      const mult = this.combo.multiplier();
      this.score.awardRune(mult);
      this.currentSequence.cursor += 1;
      const isFinal =
        this.currentSequence.cursor >= this.currentSequence.spec.length;
      this.onEvent?.({
        type: 'rune-correct',
        rune,
        combo: this.combo.current(),
        multiplier: mult,
        isFinal,
      });

      if (isFinal) {
        const completedSpec = this.currentSequence.spec;
        this.score.awardSequenceBonus(mult);
        this.onEvent?.({
          type: 'sequence-completed',
          spec: completedSpec,
          multiplier: mult,
        });
        this.loadNextSequence();
      }
    } else {
      this.combo.miss();
      this.missLockoutSec = MISS_LOCKOUT_SEC;
      this.onEvent?.({ type: 'rune-wrong', expected, actual: rune });
      // cursor는 그대로 — 정답 키만 받아들임. lockout 동안은 모든 입력 무시.
    }
  }

  private endRound(): void {
    this.phase = 'ENDED';
    const finalScore = this.score.current();
    const completed = this.score.completed();
    const maxCombo = this.combo.max();

    this.onEvent?.({ type: 'round-ended', finalScore });
    this.onResult?.({
      score: finalScore,
      detail: `${completed}시퀀스 / 최대 ${maxCombo}콤보`,
      totalCompletedSequences: completed,
      maxCombo,
    });
  }
}

import { Player } from './entities/Player';
import type { Bullet } from './entities/Bullet';
import { InputSystem } from './systems/InputSystem';
import { SpawnSystem } from './systems/SpawnSystem';
import { CollisionSystem } from './systems/CollisionSystem';
import { PhaseSystem } from './systems/PhaseSystem';
import { SeededRandom } from '../utils/SeededRandom';
import {
  COUNTDOWN_START,
  GAME_DURATION_SEC,
  MAX_DELTA_TIME_SEC,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import type {
  BulletDodgeEvent,
  BulletDodgeResult,
  GamePhase,
} from './types';

/**
 * BulletDodgeGame 생성 옵션.
 *
 * 외부 세계(Shell, 네트워크)와 닿는 유일한 접점.
 * 공통팀이 MiniGame 인터페이스를 확정하면, react/ 레이어에서
 * 이 옵션을 공통 인터페이스에 매핑하는 어댑터를 만든다.
 */
export interface BulletDodgeOptions {
  /**
   * 결정론적 시뮬레이션용 시드.
   * 미지정 시 Date.now()로 자동 생성 (싱글플레이 모드).
   * 멀티플레이에서는 서버가 모든 클라에 동일한 값을 내려준다.
   */
  seed?: number;

  /** 게임 종료 시(성공/실패 모두) 1회 호출. */
  onResult?: (result: BulletDodgeResult) => void;

  /**
   * 게임 중 의미있는 순간에 호출.
   * 페이즈 업, 사망 순간 등. UI 이펙트나 서버 방송의 원천.
   */
  onEvent?: (event: BulletDodgeEvent) => void;

  /**
   * 외부에서 관찰할 수 있게 내부 상태를 노출할지 여부.
   * 렌더러가 player/bullets를 읽어가야 하므로 기본 true.
   */
  exposeState?: boolean;
}

/**
 * 외부(렌더러)에서 읽기 전용으로 접근하는 게임 상태 스냅샷.
 * 렌더러는 이것만 알면 그릴 수 있다.
 */
export interface GameSnapshot {
  phase: GamePhase;
  player: Player;
  bullets: readonly Bullet[];
  currentPhase: number;           // 숫자 페이즈 (1~N)
  maxPhase: number;
  elapsedSec: number;             // 플레이 경과 시간
  remainingSec: number;           // 남은 시간
  countdownValue: number;         // COUNTDOWN 중일 때 3→2→1, 외엔 0
  /** 페이즈 전환 순간 토스트 표시용. 표시 후 clearBanner 호출. */
  bannerText: string | null;
}

/**
 * bullet-dodge의 게임 코어. 시스템들을 조율하고 상태 전이를 관리.
 *
 * [책임 범위]
 * - 상태 머신 (IDLE / COUNTDOWN / PLAYING / CLEARED / DEAD)
 * - 각 틱에서 시스템 호출 순서 결정
 * - 결과 및 이벤트 콜백 호출
 *
 * [책임이 아닌 것]
 * - requestAnimationFrame 루프 (react/ 담당)
 * - Canvas 렌더링 (render/ 담당)
 * - 네트워크 통신 (공통팀 담당)
 *
 * [사용 흐름 예시]
 *   const game = new BulletDodgeGame({ seed: 12345, onResult: ... });
 *   game.startCountdown();           // COUNTDOWN 시작
 *   // 매 프레임:
 *   game.tick(deltaTimeSec);         // 상태 전이 + 시스템 갱신
 *   const snap = game.getSnapshot(); // 렌더링용 스냅샷 획득
 *   // 종료 시:
 *   game.dispose();                  // 리스너 해제
 */
export class BulletDodgeGame {
  // --- 시스템 & 엔티티 ---
  private readonly rng: SeededRandom;
  private readonly input: InputSystem;
  private readonly spawn: SpawnSystem;
  private readonly collision: CollisionSystem;
  private readonly phaseSystem: PhaseSystem;
  private player: Player;
  private bullets: Bullet[] = [];

  // --- 상태 ---
  private phase: GamePhase = 'IDLE';
  private elapsedSec = 0;        // PLAYING 중 경과시간만 누적
  private countdownSec = 0;      // COUNTDOWN 중 누적시간 (정수 단위로 카운트)
  private bannerText: string | null = null;
  private bannerTimeLeftSec = 0; // 배너 표시 남은 시간

  // --- 콜백 ---
  private readonly onResult?: (r: BulletDodgeResult) => void;
  private readonly onEvent?: (e: BulletDodgeEvent) => void;

  constructor(options: BulletDodgeOptions = {}) {
    const seed = options.seed ?? Date.now();
    this.rng = new SeededRandom(seed);

    this.input = new InputSystem();
    this.spawn = new SpawnSystem(this.rng);
    this.collision = new CollisionSystem();
    this.phaseSystem = new PhaseSystem();

    // 플레이어는 월드 중앙에서 시작
    this.player = new Player({ x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 });

    if (options.onResult !== undefined) this.onResult = options.onResult;
    if (options.onEvent !== undefined) this.onEvent = options.onEvent;
  }

  // ============================================================
  //  공개 API — react/ 레이어에서 호출
  // ============================================================

  /** 카운트다운 시작. IDLE에서만 유효. */
  startCountdown(): void {
    if (this.phase !== 'IDLE') return;
    this.phase = 'COUNTDOWN';
    this.countdownSec = 0;
    this.setBanner(String(COUNTDOWN_START), 1);
  }

  /**
   * 1틱 진행. deltaTime은 초 단위.
   * 호출 측(react/)이 requestAnimationFrame에서 계산해 넘겨준다.
   */
  tick(dt: number): void {
    // dt 상한 클램프: 탭 전환 후 복귀 시 총알 순간이동 방지
    const safeDt = Math.min(dt, MAX_DELTA_TIME_SEC);

    // 배너 타이머는 모든 phase에서 감소 (표시 후 지워져야 하니까)
    this.updateBanner(safeDt);

    switch (this.phase) {
      case 'COUNTDOWN':
        this.tickCountdown(safeDt);
        break;
      case 'PLAYING':
        this.tickPlaying(safeDt);
        break;
      // IDLE / CLEARED / DEAD 상태에서는 진행 없음
    }
  }

  /**
   * 외부(컴포넌트)에서 PLAYING 진입 시 절대시각 기준으로 elapsed를 보정.
   * 예: 게임 시작 절대시각보다 mount/PLAYING 진입이 늦었다면 그만큼 elapsed를 미리 더해
   * 모든 클라이언트가 동일 wall-clock에 게임이 종료되도록 정렬.
   *
   * 새로고침 재합류 케이스: phase가 COUNTDOWN 상태여도 elapsedSec이 양수면 즉시
   * PLAYING으로 강제 진입 후 catch-up. 카운트다운 3초를 다시 보지 않도록.
   */
  catchUpElapsed(elapsedSec: number): void {
    if (elapsedSec <= 0) return;
    if (this.phase === 'COUNTDOWN' || this.phase === 'IDLE') {
      this.phase = 'PLAYING';
      this.countdownSec = 0;
      // startCountdown이 미리 설정한 "3" 배너 즉시 제거 — 재합류 시 카운트다운 잔상 방지.
      this.bannerText = null;
      this.bannerTimeLeftSec = 0;
    }
    if (this.phase !== 'PLAYING') return;
    this.elapsedSec = Math.max(this.elapsedSec, elapsedSec);
    // phase system도 elapsed 기준이므로 재호출해서 점프
    this.phaseSystem.update(this.elapsedSec);
  }

  /** 렌더러용 스냅샷. 매 프레임 생성되므로 가볍게 유지. */
  getSnapshot(): GameSnapshot {
    return {
      phase: this.phase,
      player: this.player,
      bullets: this.bullets,
      currentPhase: this.phaseSystem.getCurrentPhase(),
      maxPhase: this.phaseSystem.getMaxPhase(),
      elapsedSec: this.elapsedSec,
      remainingSec: Math.max(0, GAME_DURATION_SEC - this.elapsedSec),
      countdownValue: this.computeCountdownValue(),
      bannerText: this.bannerText,
    };
  }

  /**
   * 게임 재시작. 현재 phase가 무엇이든 초기 상태로 되돌림.
   * seed가 바뀌지 않으면 탄막 패턴은 동일.
   */
  restart(): void {
    this.bullets = [];
    this.player = new Player({ x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 });
    this.elapsedSec = 0;
    this.countdownSec = 0;
    this.bannerText = null;
    this.bannerTimeLeftSec = 0;
    this.spawn.reset();
    this.phaseSystem.reset();
    this.phase = 'IDLE';
  }

  /** 메모리 해제. 언마운트 시 반드시 호출. */
  dispose(): void {
    this.input.dispose();
    this.bullets = [];
  }

  // ============================================================
  //  상태별 틱 로직
  // ============================================================

  private tickCountdown(dt: number): void {
    this.countdownSec += dt;
    const value = this.computeCountdownValue();

    if (value <= 0) {
      // 카운트다운 종료 → PLAYING 진입
      this.phase = 'PLAYING';
      this.setBanner('START!', 0.6);
      return;
    }

    // 숫자가 바뀌는 순간에만 배너 갱신 (매 프레임 덮어쓰지 않음)
    if (!this.bannerText || this.bannerText !== String(value)) {
      this.setBanner(String(value), 1);
    }
  }

  private tickPlaying(dt: number): void {
    this.elapsedSec += dt;

    // 1. 페이즈 전환 감지 (먼저 해야 이번 틱 스폰이 새 페이즈 적용받음)
    const newPhase = this.phaseSystem.update(this.elapsedSec);
    if (newPhase !== null && newPhase > 1) {
      // phase 1은 시작 직후라 배너 생략. 2 이상에서만 "Phase N!" 표시.
      this.setBanner(`Phase ${newPhase}!`, 1);
      this.emitEvent({
        type: 'phase-up',
        phase: newPhase,
        elapsedSec: this.elapsedSec,
      });
    }

    // 2. 플레이어 이동
    this.player.update(this.input.getState(), dt);

    // 3. 총알 스폰
    const newBullets = this.spawn.update(
      this.elapsedSec,
      this.phaseSystem.getCurrentPhase(),
      this.player,
    );
    if (newBullets.length > 0) {
      this.bullets.push(...newBullets);
    }

    // 4. 총알 이동 + 화면 밖 제거
    //    뒤에서부터 순회하며 splice: 인덱스 꼬임 방지
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const bullet = this.bullets[i];
      if (!bullet) continue;
      bullet.update(dt);
      if (bullet.isOutOfBounds()) {
        this.bullets.splice(i, 1);
      }
    }

    // 5. 충돌 판정
    if (this.collision.checkPlayerHit(this.player, this.bullets)) {
      this.handleDeath();
      return;
    }

    // 6. 시간 종료 판정
    if (this.elapsedSec >= GAME_DURATION_SEC) {
      this.handleClear();
    }
  }

  // ============================================================
  //  종료 처리
  // ============================================================

  private handleDeath(): void {
    this.phase = 'DEAD';
    const survival = this.elapsedSec;
    this.setBanner(`GAME OVER\n기록: ${survival.toFixed(1)}초`, Infinity);
    this.emitEvent({ type: 'died', survivalTimeSec: survival });
    this.emitResult({
      cleared: false,
      survivalTimeSec: survival,
      maxPhase: this.phaseSystem.getCurrentPhase(),
      score: this.computeScore(survival, false),
    });
  }

  private handleClear(): void {
    this.phase = 'CLEARED';
    const survival = GAME_DURATION_SEC;
    this.setBanner('MISSION CLEAR!\n최고 점수 달성!', Infinity);
    this.emitEvent({ type: 'cleared', survivalTimeSec: survival });
    this.emitResult({
      cleared: true,
      survivalTimeSec: survival,
      maxPhase: this.phaseSystem.getMaxPhase(),
      score: this.computeScore(survival, true),
    });
  }

  /**
   * 점수 계산. 현재는 "생존시간 × 100 + 클리어 보너스" 단순 공식.
   * 공통팀이 점수 규칙을 내려주면 그때 재조정.
   */
  private computeScore(survivalSec: number, cleared: boolean): number {
    const base = Math.floor(survivalSec * 100);
    const bonus = cleared ? 1000 : 0;
    return base + bonus;
  }

  // ============================================================
  //  배너 (UI 토스트)
  // ============================================================

  private setBanner(text: string, durationSec: number): void {
    this.bannerText = text;
    this.bannerTimeLeftSec = durationSec;
  }

  private updateBanner(dt: number): void {
    if (this.bannerText === null) return;
    // Infinity는 감소시키지 않음 (게임오버 배너는 계속 표시)
    if (this.bannerTimeLeftSec === Infinity) return;
    this.bannerTimeLeftSec -= dt;
    if (this.bannerTimeLeftSec <= 0) {
      this.bannerText = null;
    }
  }

  // ============================================================
  //  유틸
  // ============================================================

  /**
   * 카운트다운 남은 숫자 계산. 3초짜리 카운트다운이면 3 → 2 → 1 → 0.
   * 0이 되면 카운트다운 종료 신호.
   */
  private computeCountdownValue(): number {
    // countdownSec이 0일 때 3, 1초 지났을 때 2, 2초 지났을 때 1, 3초 지났을 때 0
    return Math.max(0, COUNTDOWN_START - Math.floor(this.countdownSec));
  }

  private emitEvent(event: BulletDodgeEvent): void {
    this.onEvent?.(event);
  }

  private emitResult(result: BulletDodgeResult): void {
    this.onResult?.(result);
  }
}
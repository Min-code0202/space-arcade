import { generateMap, getSpeed } from './MapGenerator.js';
import { createPlayer, updatePlayer, enterFlight, exitFlight, enterFlip, exitFlip } from './PhysicsEngine.js';
import { checkCollisions } from './CollisionSystem.js';
import { createScore, onObstaclePassed, onCoinCollected, onHit, toPayload } from './ScoreManager.js';
import { render } from './Renderer.js';
import { ParticleSystem } from './ParticleSystem.js';
import { SoundManager } from './SoundManager.js';
import { BgmPlayer } from './BgmPlayer.js';
import { CANVAS, SCORE, PHASE as P, FINISH, COUNTDOWN, PHASE_CLEAR_BONUS } from './constants.js';

export class GameEngine {
  constructor(canvas, { seed, roomId, userId, onStateChange, onFinish, sprites = {}, initialScore = null }) {
    this.canvas   = canvas;
    this.ctx      = canvas.getContext('2d');
    this.seed     = seed;
    this.roomId   = roomId;
    this.userId   = userId;
    this.sprites  = sprites;
    this.onStateChange = onStateChange;
    this.onFinish      = onFinish;
    // 새로고침 재합류 — init() 에서 score 머지에 사용.
    this.initialScore  = initialScore;

    canvas.width  = CANVAS.W;
    canvas.height = CANVAS.H;
    // DALL-E painterly 에셋이라 smoothing ON + high quality
    // (기존 nearest-neighbor 는 1254→56 축소 시 엣지 깨짐)
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
  }

  init() {
    const { objects, phases, specialties } = generateMap(this.seed);
    this.objects     = objects;
    this.phases      = phases;
    this.specialties = specialties;  // 결과창에서 "이번 런 특징" 표시
    this.player   = createPlayer();
    // totalObstacles: 클러스터 대표만 카운트 (콤보/N 배율 일관성 유지)
    this.score    = createScore(
      objects.filter(o =>
        o.type !== 'coin' && o.type !== 'finish' && o.type !== 'gate'
        && o.countsAsObstacle !== false
      ).length
    );
    // 새로고침 재합류 — 외부에서 주입된 init score를 score 객체에 머지.
    if (this.initialScore && typeof this.initialScore === 'object') {
      const init = this.initialScore;
      if (typeof init.coinScore === 'number' && init.coinScore > 0) {
        this.score.coinScore = init.coinScore;
      }
      if (typeof init.missCount === 'number' && init.missCount > 0) {
        this.score.missCount = init.missCount;
      }
      if (typeof init.maxCombo === 'number' && init.maxCombo > 0) {
        this.score.maxCombo = init.maxCombo;
      }
    }
    this.scrollX         = 0;
    this.elapsedMs       = 0;
    this.lastTime        = null;
    this.rafId           = null;
    this.finished        = false;
    this.exitPending     = false;
    this.exitTimer       = 0;
    this.input           = { jump: false, jumpJustPressed: false };
    this.bgTint          = null;
    this.currentPhase    = phases[0].name;
    this.gateEffect      = null;
    this.shake           = { x: 0, y: 0, timer: 0, intensity: 0 };
    this.particles       = new ParticleSystem();
    this.sound           = this.sound ?? new SoundManager();
    this.bgm             = this.bgm   ?? new BgmPlayer();
    this.trail           = [];
    this.timeoutPending  = false;
    this.timeoutTimer    = 0;

    // 카운트다운 상태
    this.countdownTimer  = COUNTDOWN.DURATION;
    this.countdownLabel  = '3';
    this.isPlaying       = false;

    // 페이즈 퍼펙트 (miss 0 으로 페이즈 종료 시 보너스)
    this._phaseStartMissCount = 0;
    this._phaseClearTick      = 0;
    this._phaseClearEvent     = null;
    this.phaseClears          = [];

    // 콤보 마일스톤
    this._milestoneTick = 0;
    this._lastMilestone = null;

    // 일시정지
    this.isPaused = false;

    // 첫 페이즈가 FLIP/FLIGHT일 경우 플레이어 물리도 그 모드로 (시드 의존 버그 수정)
    switch (this.currentPhase) {
      case 'FLIGHT':
        enterFlight(this.player);
        this.bgTint = P.FLIGHT.bgTint;
        break;
      case 'FLIP':
        enterFlip(this.player);
        this.bgTint = P.FLIP.bgTint;
        break;
      // NORMAL/EXTREME은 createPlayer 기본 상태 그대로
    }

    this._bindInput();
  }

  start() {
    this.lastTime = performance.now();
    this.rafId    = requestAnimationFrame(this._loop.bind(this));
    // 첫 프레임에 초기 페이즈 알림 전송 (일관성)
    this._emitInitial();
    // BGM 시작 — 첫 키 입력(unlock) 시 ensurePlaying으로 autoplay 차단 복구
    this.bgm?.start();
  }

  destroy() {
    cancelAnimationFrame(this.rafId);
    this._unbindInput();
    this.bgm?.stop();
    if (this._finishTimer) {
      clearTimeout(this._finishTimer);
      this._finishTimer = null;
    }
  }

  /**
   * 외부에서 절대 wall-clock 기준으로 elapsedMs를 catch-up.
   * 늦게 mount된 클라이언트가 호출 → 모든 클라이언트가 동일 시각에 게임 종료하도록 정렬.
   * 60s 이상이면 다음 tick에서 자동으로 _finish('cleared') 트리거됨.
   *
   * 카운트다운(3s)도 함께 catch-up — 새로고침 재합류 시 카운트다운이 새로 진행되면
   * 그 3초만큼 손해 + 게임 시간 어긋남. elapsedMs가 카운트다운 길이 이상이면 즉시 isPlaying.
   */
  catchUpElapsed(elapsedMs) {
    if (this.finished || elapsedMs <= 0) return;
    // 카운트다운 fast-forward — countdownTimer를 0으로 만들고 isPlaying 활성화.
    if (!this.isPlaying) {
      this.countdownTimer = 0;
      this.countdownLabel = '';
      this.isPlaying = true;
      this.onStateChange({
        phase:        this.currentPhase,
        phaseChanged: this.currentPhase,
        countdown:    { active: false, label: '', timer: 0 },
      });
    }
    this.elapsedMs = Math.max(this.elapsedMs, elapsedMs);
  }

  _emitInitial() {
    this.onStateChange({
      elapsedMs:     0,
      combo:         0,
      coinScore:     0,
      missCount:     0,
      phase:         this.currentPhase,
      phaseChanged:  null,
      victoryActive: false,
      victoryReason: null,
      milestoneEvent:null,
      phaseClearEvent:null,
      paused:        false,
      countdown:     { active: true, label: this.countdownLabel, timer: this.countdownTimer },
    });
  }

  // ── 메인 루프 ────────────────────────────────────

  /**
   * 백그라운드에서 raf가 정지하면 복귀 시 큰 timestamp gap이 들어옴 →
   * 정상 dt(<=50ms)는 그대로, 큰 gap은 고정 step(16ms)으로 fast-forward해서 wall-clock에 catch-up.
   * 안 그러면 다른 플레이어 대비 혼자 시간 안 흐른 효과 → 동기화 늦음.
   * 상한 90s — 가장 긴 게임 길이 + 여유. 1분 게임 풀 catch-up 가능.
   */
  _loop(timestamp) {
    if (this.finished) return;

    const FAST_FORWARD_GAP_MS = 100;
    const FAST_FORWARD_STEP_MS = 16;
    const FAST_FORWARD_MAX_MS = 90_000;
    const NORMAL_MAX_DT_S = 0.05;

    const rawDtMs = timestamp - this.lastTime;
    this.lastTime = timestamp;

    if (rawDtMs > FAST_FORWARD_GAP_MS) {
      // 백그라운드 복귀 — fast-forward로 시간 보정
      let remaining = Math.min(rawDtMs, FAST_FORWARD_MAX_MS);
      while (remaining > 0 && !this.finished) {
        const stepMs = Math.min(FAST_FORWARD_STEP_MS, remaining);
        const stepS = stepMs / 1000;
        if (!this.isPlaying) {
          this._updateCountdown(stepS);
        } else if (!this.isPaused) {
          if (!this.exitPending && !this.timeoutPending) {
            this.elapsedMs += stepMs;
          }
          this._update(stepS);
        }
        remaining -= stepMs;
      }
      this._render();
      this.rafId = requestAnimationFrame(this._loop.bind(this));
      return;
    }

    const dt = Math.min(rawDtMs / 1000, NORMAL_MAX_DT_S);

    if (!this.isPlaying) {
      this._updateCountdown(dt);
      this._render();
      this.rafId = requestAnimationFrame(this._loop.bind(this));
      return;
    }

    if (this.isPaused) {
      // 일시정지 — 시간/피직스 정지. 렌더만 지속
      this._render();
      this.rafId = requestAnimationFrame(this._loop.bind(this));
      return;
    }

    if (!this.exitPending && !this.timeoutPending) {
      this.elapsedMs += dt * 1000;
    }

    this._update(dt);
    this._render();

    this.rafId = requestAnimationFrame(this._loop.bind(this));
  }

  // ── 카운트다운 ────────────────────────────────────

  _updateCountdown(dt) {
    this.countdownTimer -= dt;
    const elapsed = COUNTDOWN.DURATION - this.countdownTimer;

    // 3,2,1 → GO
    let label;
    if      (elapsed < COUNTDOWN.STEP * 1) label = '3';
    else if (elapsed < COUNTDOWN.STEP * 2) label = '2';
    else if (elapsed < COUNTDOWN.STEP * 3) label = '1';
    else                                   label = '시작';   // HEXA/PLAGUE와 통일

    const changed = label !== this.countdownLabel;
    this.countdownLabel = label;

    // ambient 파티클 + 플레이어 제자리 준비 상태 유지 (run 상태 고정)
    this.particles.update(dt);
    this.particles.updateAmbient(dt, this.currentPhase, CANVAS.W, CANVAS.H);
    this.player.state = 'run';
    this.trail.push({ x: this.player.x, y: this.player.y });
    if (this.trail.length > 8) this.trail.shift();

    if (this.countdownTimer <= 0) {
      this.isPlaying = true;
      this.gateEffect = { phase: this.currentPhase, alpha: 1.0, timer: 0.7 };
      this.particles.emitGate(CANVAS.W / 2, CANVAS.H / 2, this.currentPhase);
      this.onStateChange({
        phase:        this.currentPhase,
        phaseChanged: this.currentPhase,
        countdown:    { active: false, label: '', timer: 0 },
      });
      return;
    }

    if (changed) {
      if (import.meta.env?.DEV) {
        console.info('[countdown]', label, 'timer=', this.countdownTimer.toFixed(2));
      }
      this.onStateChange({
        countdown: { active: true, label, timer: this.countdownTimer },
      });
    }
  }

  // ── 메인 업데이트 ───────────────────────────────────

  _update(dt) {
    const speed = getSpeed(this.elapsedMs / 60000, this.currentPhase);

    if (this.exitPending) {
      this.scrollX += (speed + FINISH.EXIT_SPEED_BONUS) * dt;
    } else {
      this.scrollX += speed * dt;
    }

    // 동적 장애물 상태 갱신 (시간 기반 위치/활성 플래그)
    this._updateDynamicObjects();

    updatePlayer(this.player, this.input, dt);
    this.input.jumpJustPressed = false;

    for (const obj of this.objects) {
      obj.screenX = obj.worldX - this.scrollX;
    }

    const visible = this.objects.filter(o =>
      o.screenX > -100 && o.screenX < CANVAS.W + 100
    );

    if (!this.exitPending && !this.timeoutPending) {
      checkCollisions(
        this.player, visible,
        () => this._onHit(),
        (obj) => this._onCoin(obj),
        (kind, obj) => this._onPassed(kind, obj),
      );
    }

    this.trail.push({ x: this.player.x, y: this.player.y });
    if (this.trail.length > 8) this.trail.shift();

    this.particles.update(dt);
    this.particles.updateAmbient(dt, this.currentPhase, CANVAS.W, CANVAS.H);

    if (this.shake.timer > 0) {
      this.shake.timer -= dt;
      const mag = this.shake.intensity * (this.shake.timer / 0.25);
      this.shake.x = (Math.random() * 2 - 1) * mag;
      this.shake.y = (Math.random() * 2 - 1) * mag;
    } else {
      this.shake.x = 0;
      this.shake.y = 0;
    }

    if (this.gateEffect) {
      this.gateEffect.timer -= dt;
      // duration은 초기 timer 값과 동일하게 fade (0.7s or 0.9s for finish)
      const initT = this.gateEffect.phase === 'FINISH' ? 0.9 : 0.7;
      this.gateEffect.alpha = Math.max(0, this.gateEffect.timer / initT);
      if (this.gateEffect.timer <= 0) this.gateEffect = null;
    }

    if (this.elapsedMs >= 60000 && !this.finished && !this.timeoutPending && !this.exitPending) {
      this.timeoutPending = true;
      this.timeoutTimer   = FINISH.EXIT_DURATION;
      this.input.jump     = false;
    }
    if (this.timeoutPending) {
      this.timeoutTimer -= dt;
      if (this.timeoutTimer <= 0) this._finish('timeout');
    }

    if (this.exitPending) {
      this.exitTimer -= dt;
      if (this.exitTimer <= 0) this._finish('cleared');
    }

    this._syncState();
  }

  _render() {
    render(this.ctx, {
      player:         this.player,
      visibleObjects: this.objects.filter(o => o.screenX > -100 && o.screenX < CANVAS.W + 100),
      scrollX:        this.scrollX,
      elapsedMs:      this.elapsedMs,
      bgTint:         this.bgTint,
      gateEffect:     this.gateEffect,
      score:          this.score,
      shake:          this.shake,
      particles:      this.particles,
      trail:          this.trail,
      phase:          this.currentPhase,
    }, this.sprites);
  }

  // ── 동적 장애물 업데이트 ─────────────────────────────

  _updateDynamicObjects() {
    const now = this.elapsedMs / 1000;
    for (const obj of this.objects) {
      if (obj.type === 'swinging_axe') {
        // 수평 진동 — centerX ± amplitude
        const ang = (2 * Math.PI * now) / obj.period + obj.phase;
        obj.xOffset = obj.amplitude * Math.sin(ang);
      } else if (obj.type === 'moving_platform') {
        // 피드백 #7: 수직 부유 — baseY ± ampY (느린 2.4s 주기)
        const ang = (2 * Math.PI * now) / obj.period + obj.phase;
        obj.yOffset = obj.ampY * Math.sin(ang);
        obj.y = obj.baseY + obj.yOffset;
      }
    }
  }

  // ── 이벤트 핸들러 ────────────────────────────────

  _onHit() {
    onHit(this.score);
    this.sound.play('hit');
    this.player.isInvincible    = true;
    this.player.invincibleTimer = SCORE.INVINCIBLE_DURATION;
    this.player.blinkTimer      = 0;
    this.shake.timer     = 0.25;
    this.shake.intensity = 6;
    this.particles.emitHit(this.player.x + 16, this.player.y + 16);
    // 스프라이트 기반 spark burst — 임팩트 강화
    this.particles.emitSparkBurst(this.player.x + 28, this.player.y + 28, 8, 220);
  }

  _onCoin(obj) {
    const prev = this.score.coinScore;
    onCoinCollected(this.score);
    this.sound.play('coin');
    const gained = this.score.coinScore - prev;
    const cx = obj.screenX + obj.w / 2;
    const cy = obj.y + obj.h / 2;
    this.particles.emitCoin(cx, cy);
    this.particles.emitSparkBurst(cx, cy, 4, 120);
    if (gained > 0) this.particles.emitScorePopup(cx, cy - 16, `+${gained}`, '#ffe080', 16);
  }

  _onPassed(kind, obj) {
    if (kind === 'finish') {
      this._enterExit();
    } else if (kind === 'gate') {
      this._enterPhase(obj.nextPhase);
    } else {
      const milestone = onObstaclePassed(this.score);
      // 통과 시 작은 콤보 popup — 플레이어 위에 "+3", "+5" 등 살짝 떠오름
      if (this.score.combo > 1) {
        const color = this.score.combo >= 10 ? '#ffe080'
                    : this.score.combo >= 5  ? '#ffc040'
                    : '#c8a060';
        this.particles.emitScorePopup(
          this.player.x + 28, this.player.y - 4,
          `+${this.score.combo}`, color, 12,
        );
      }
      if (milestone) {
        this._milestoneTick += 1;
        this._lastMilestone = { ...milestone, tick: this._milestoneTick };
        this.sound.play('milestone');
        this.particles.emitSparkBurst(this.player.x + 28, this.player.y + 16, 12, 180);
        this.shake.timer = 0.18; this.shake.intensity = 4;
      }
    }
  }

  _enterExit() {
    if (this.exitPending || this.finished) return;
    this.exitPending = true;
    this.exitTimer   = FINISH.EXIT_DURATION;
    this.input.jump  = false;
    this.player.isInvincible    = true;
    this.player.invincibleTimer = FINISH.EXIT_DURATION + 1;
    // gate_finish 스프라이트 오버레이 — 골인 연출
    this.gateEffect  = { phase: 'FINISH', alpha: 1.0, timer: 0.9 };
    this.particles.emitGate(CANVAS.W / 2, CANVAS.H / 2, this.currentPhase);
  }

  _finish(reason) {
    if (this.finished) return;
    this.finished = true;
    this.sound.play('clear');
    // 마지막 페이즈 퍼펙트 체크 — cleared 시
    if (reason === 'cleared' && this.score.missCount === this._phaseStartMissCount) {
      const bonus = PHASE_CLEAR_BONUS[this.currentPhase] ?? 0;
      if (bonus > 0) {
        this.score.coinScore += bonus;
        this.phaseClears.push({ phase: this.currentPhase, bonus });
      }
    }
    cancelAnimationFrame(this.rafId);
    const payload = toPayload(this.score, this.seed, this.roomId, this.userId, reason);
    payload.phaseClears = this.phaseClears;
    payload.specialties = this.specialties;
    // VictoryBanner 1.0s 전환 — HUD 에 즉시 알림 후 결과창
    this.onStateChange({
      elapsedMs:     this.elapsedMs,
      combo:         this.score.combo,
      coinScore:     this.score.coinScore,
      missCount:     this.score.missCount,
      phase:         this.currentPhase,
      phaseChanged:  null,
      victoryActive: true,
      victoryReason: reason,
      countdown:     { active: false, label: '', timer: 0 },
    });
    // 축하 파티클 + flash
    this.particles.emitGate(CANVAS.W / 2, CANVAS.H / 2, this.currentPhase);
    this.gateEffect = { phase: this.currentPhase, alpha: 1.0, timer: 0.8 };
    this.shake.timer = 0.2; this.shake.intensity = 5;
    // tracked timer — destroy() 시 clear되어 unmount 후 onFinish 발화 race 차단.
    this._finishTimer = setTimeout(() => {
      this._finishTimer = null;
      try { this.onFinish(payload); }
      catch (e) { console.error('[GameEngine] onFinish threw', e); }
    }, FINISH.RESULT_DELAY * 1000);
  }

  // ── 페이즈 전환 ─────────────────────────────────────

  _enterPhase(phase) {
    if (phase === this.currentPhase) return;

    // 페이즈 퍼펙트 보너스 — 이전 페이즈 miss 0 이면 지급
    const prevPhase = this.currentPhase;
    if (this.score.missCount === this._phaseStartMissCount) {
      const bonus = PHASE_CLEAR_BONUS[prevPhase] ?? 0;
      if (bonus > 0) {
        this.score.coinScore += bonus;
        this.phaseClears.push({ phase: prevPhase, bonus });
        this._phaseClearTick += 1;
        this._phaseClearEvent = {
          phase: prevPhase, bonus, tick: this._phaseClearTick,
        };
      }
    }
    this._phaseStartMissCount = this.score.missCount;

    this.currentPhase = phase;
    this.sound.play('phase_transition');

    switch (phase) {
      case 'FLIGHT':
        enterFlight(this.player);
        this.bgTint = P.FLIGHT.bgTint;
        break;
      case 'FLIP':
        enterFlip(this.player);
        this.bgTint = P.FLIP.bgTint;
        break;
      case 'EXTREME':
        if (this.player.mode === 'FLIGHT') exitFlight(this.player);
        if (this.player.mode === 'FLIP')   exitFlip(this.player);
        this.bgTint = P.EXTREME.bgTint;
        break;
      case 'NORMAL':
      default:
        if (this.player.mode === 'FLIGHT') exitFlight(this.player);
        if (this.player.mode === 'FLIP')   exitFlip(this.player);
        this.bgTint = P.NORMAL.bgTint;
        break;
    }

    this.gateEffect = { phase, alpha: 1.0, timer: 0.7 };
    this.particles.emitGate(CANVAS.W / 2, CANVAS.H / 2, phase);

    this.onStateChange({
      elapsedMs:    this.elapsedMs,
      combo:        this.score.combo,
      coinScore:    this.score.coinScore,
      missCount:    this.score.missCount,
      phase:        this.currentPhase,
      phaseChanged: phase,
      countdown:    { active: false, label: '', timer: 0 },
    });
  }

  // ── 인풋 ─────────────────────────────────────────

  _bindInput() {
    this._onKeyDown = (e) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        // 브라우저 autoplay 정책: 첫 user gesture에서 AudioContext 활성화 + BGM 재시도
        this.sound.unlock();
        this.bgm?.ensurePlaying();
        if (!this.isPlaying || this.timeoutPending || this.exitPending || this.isPaused) return;
        if (!this.input.jump) {
          this.input.jumpJustPressed = true;
          this.sound.play('jump');
        }
        this.input.jump = true;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        this.togglePause();
      }
    };
    this._onKeyUp = (e) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        this.input.jump = false;
      }
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup',   this._onKeyUp);
  }

  togglePause() {
    if (!this.isPlaying || this.finished || this.timeoutPending || this.exitPending) return;
    this.isPaused = !this.isPaused;
    this._syncState(true);
  }

  _unbindInput() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup',   this._onKeyUp);
  }

  // ── React 동기화 ──────────────────────────────────

  _lastSync = 0;
  _syncState(force = false) {
    const now = performance.now();
    const hasMilestone   = this._lastMilestone && this._lastMilestone.tick !== (this._lastSentMilestoneTick ?? 0);
    const hasPhaseClear  = this._phaseClearEvent && this._phaseClearEvent.tick !== (this._lastSentPhaseClearTick ?? 0);
    if (!force && !hasMilestone && !hasPhaseClear && now - this._lastSync < 100) return;
    this._lastSync = now;
    if (hasMilestone)  this._lastSentMilestoneTick = this._lastMilestone.tick;
    if (hasPhaseClear) this._lastSentPhaseClearTick = this._phaseClearEvent.tick;
    this.onStateChange({
      elapsedMs:       this.elapsedMs,
      combo:           this.score.combo,
      coinScore:       this.score.coinScore,
      missCount:       this.score.missCount,
      phase:           this.currentPhase,
      phaseChanged:    null,
      milestoneEvent:  this._lastMilestone,
      phaseClearEvent: this._phaseClearEvent,
      paused:          this.isPaused,
      countdown:       { active: false, label: '', timer: 0 },
    });
  }
}

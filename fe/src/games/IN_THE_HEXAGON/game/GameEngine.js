import { generateWallMap, getPhaseAt, getUpcomingPhase } from './WallGenerator.js';
import { createPlayer, updatePlayer, updateWalls } from './PhysicsEngine.js';
import { checkCollisions } from './CollisionSystem.js';
import { createScore, onHit, onWallPassed, toPayload } from './ScoreManager.js';
import { render } from './Renderer.js';
import { ParticleSystem } from './ParticleSystem.js';
import { AudioManager } from './AudioManager.js';
import { SoundManager } from './SoundManager.js';
import { selectBgmBySeed } from './bgmManifest.js';
import { SeededRandom } from './SeededRandom.js';
import { CANVAS, WALL, PHASE, PHASE_TIMELINE, SCORE, FINISH, COUNTDOWN, DIFF, DASH, PLAYER, PHASE_CLEAR_BONUS, TRANSITION_WAVE, TELEGRAPH } from './constants.js';
import { gapCenterNow, normAngle } from './PolygonGeometry.js';

// 피드백 v4 #3: 마지막 페이즈 끝 2.5초 = "피날레" 구간 (벽 스폰 없음)
const FINALE_DURATION_MS = 2500;

export class GameEngine {
  constructor(canvas, { seed, roomId, userId, onStateChange, onFinish, sprites = {}, initialScore = null }) {
    this.canvas = canvas;
    this.ctx    = canvas.getContext('2d');
    this.seed   = seed;
    this.roomId = roomId;
    this.userId = userId;
    this.sprites = sprites;
    this.onStateChange = onStateChange;
    this.onFinish = onFinish;
    // 새로고침 재합류 — init() 에서 score 머지에 사용.
    this.initialScore = initialScore;

    canvas.width  = CANVAS.W;
    canvas.height = CANVAS.H;
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
  }

  init() {
    // BGM 시드 분리 — wall RNG와 호출 순서가 섞이면 같은 시드라도 wall map 변동.
    // 시드를 단순 변형해 독립 RNG 생성.
    const bgmRng = new SeededRandom(((this.seed * 2654435761) ^ 0x9e3779b9) >>> 0);
    this.selectedBgms = selectBgmBySeed(bgmRng);

    this.allWalls = generateWallMap(this.seed, this.selectedBgms);
    // radius/_initialized 는 lazy (첫 등장 시 경과시간 반영해 초기화)

    // BGM 매니저 — preload는 lazy (첫 user gesture에서 audio context 활성화 후)
    this.audio = new AudioManager(this.selectedBgms);
    this.audio.preload();

    this.player = createPlayer();
    this.score  = createScore(this.allWalls.length);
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

    this.elapsedMs = 0;
    this.lastTime  = null;
    this.rafId     = null;
    this.finished  = false;

    this.currentPhase = 'JAZZ';
    this.polygonN     = PHASE.JAZZ.n;
    this.polyTransition = null;               // { timer, fromN, toN, half }
    this.cameraRot    = 0;
    this.cameraRotSpeed = 0.09;               // rad/s — "꾸물꾸물" 감각 해소 (0.18→0.09)
    this.gateEffect   = null;
    this.shake        = { x: 0, y: 0, timer: 0, intensity: 0 };
    this.particles    = new ParticleSystem();
    this.sound        = this.sound ?? new SoundManager();

    this.input = { left: false, right: false, boost: false };
    this.dashRequested = false;

    // 카운트다운
    this.countdownTimer = COUNTDOWN.DURATION;
    this.countdownLabel = '3';
    this.isPlaying      = false;
    this.isPaused       = false;
    this.phaseUpcoming  = null;
    this._milestoneTick = 0;
    this._lastMilestone = null;
    this._lastSentMilestoneTick = 0;
    this.finaleActive   = false;
    this._finaleTriggered = false;
    this.missHint       = null;   // C3: { angle, radius, timer, maxTimer }
    this.closeCallFx    = null;   // close-call 성공 시 커서에 링 펄스
    // D1: 각 페이즈 시작 시점의 missCount 를 baseline 으로 저장 (clean clear 판정)
    this._phaseStartMissCount = 0;
    // 음악 정밀 동기 — 페이즈 진입 시점의 elapsedMs (wall spawn 시 음악 anchor로 사용)
    this._phaseStartElapsedMs = 0;
    this._phaseClearTick = 0;
    this._phaseClearEvent = null;
    this.phaseClears = [];           // { phase, bonus } 누적 (결과창 breakdown 용)

    this._bindInput();
  }

  start() {
    this.lastTime = performance.now();
    this.rafId    = requestAnimationFrame(this._loop.bind(this));
    this._emitInitial();
  }

  destroy() {
    cancelAnimationFrame(this.rafId);
    this._unbindInput();
    this.audio?.stop();
    if (this._finishTimer) {
      clearTimeout(this._finishTimer);
      this._finishTimer = null;
    }
  }

  /**
   * 외부에서 절대 wall-clock 기준으로 elapsedMs를 catch-up.
   * 늦게 mount된 클라이언트가 호출 → 모든 클라이언트가 동일 시각에 게임 종료하도록 정렬.
   *
   * 점프된 페이즈는 _update의 단발 enter로는 누락되므로(phaseClears 카운트 + audio.playPhase 미호출),
   * 점프 사이의 모든 페이즈를 walk하며 _enterPhase를 호출. BGM은 마지막 페이즈만 활성화됨.
   */
  catchUpElapsed(elapsedMs) {
    if (this.finished || elapsedMs <= 0) return;
    // 카운트다운(3s) fast-forward — 새로고침 재합류 시 카운트다운 다시 진행되면
    // 그 3초만큼 손해 + wall-clock 어긋남. elapsedMs > 0이면 즉시 isPlaying.
    if (!this.isPlaying) {
      this.countdownTimer = 0;
      this.countdownLabel = '';
      this.isPlaying = true;
      this.onStateChange({
        countdown: { active: false, label: '', timer: 0 },
      });
    }
    if (elapsedMs <= this.elapsedMs) return;
    const targetPhase = getPhaseAt(elapsedMs);
    if (targetPhase !== this.currentPhase) {
      // 시간 점프 시점 직전까지 phase enter walk — phaseClears 정확 누적 + audio 마지막 페이즈로 전환.
      const idx = PHASE_TIMELINE.findIndex((p) => p.name === targetPhase);
      const startIdx = PHASE_TIMELINE.findIndex((p) => p.name === this.currentPhase);
      if (idx > startIdx) {
        for (let i = startIdx + 1; i <= idx; i++) {
          this._enterPhase(PHASE_TIMELINE[i].name);
        }
      }
    }
    this.elapsedMs = elapsedMs;
  }

  _emitInitial() {
    this.onStateChange({
      elapsedMs:    0,
      combo:        0,
      coinScore:    0,
      missCount:    0,
      phase:        this.currentPhase,
      phaseChanged: null,
      countdown:    { active: true, label: this.countdownLabel, timer: this.countdownTimer },
    });
  }

  /**
   * 백그라운드에서 raf 정지 → 복귀 시 큰 timestamp gap. 정상 dt(<=50ms)는 그대로,
   * 큰 gap은 고정 step(16ms)으로 fast-forward해서 wall-clock에 catch-up.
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
      let remaining = Math.min(rawDtMs, FAST_FORWARD_MAX_MS);
      while (remaining > 0 && !this.finished) {
        const stepMs = Math.min(FAST_FORWARD_STEP_MS, remaining);
        const stepS = stepMs / 1000;
        if (!this.isPlaying) {
          this._updateCountdown(stepS);
        } else if (!this.isPaused) {
          this.elapsedMs += stepMs;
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
      // 정지 — 시간/피직스/파티클 전부 동결. 렌더만 지속.
      this._render();
      this.rafId = requestAnimationFrame(this._loop.bind(this));
      return;
    }

    this.elapsedMs += dt * 1000;
    this._update(dt);
    this._render();
    this.rafId = requestAnimationFrame(this._loop.bind(this));
  }

  _updateCountdown(dt) {
    this.countdownTimer -= dt;
    const elapsed = COUNTDOWN.DURATION - this.countdownTimer;
    let label;
    if      (elapsed < COUNTDOWN.STEP * 1) label = '3';
    else if (elapsed < COUNTDOWN.STEP * 2) label = '2';
    else if (elapsed < COUNTDOWN.STEP * 3) label = '1';
    else                                   label = '시작';

    const changed = label !== this.countdownLabel;
    this.countdownLabel = label;

    this.particles.update(dt);
    this.particles.updateAmbient(dt, this.currentPhase, CANVAS.W, CANVAS.H);

    if (this.countdownTimer <= 0) {
      this.isPlaying = true;
      this._phaseStartElapsedMs = this.elapsedMs;  // 첫 페이즈 음악 anchor
      this.audio?.playPhase(this.currentPhase);  // 첫 페이즈(JAZZ) BGM 시작
      this.gateEffect = { phase: this.currentPhase, alpha: 1, timer: 0.6 };
      this.particles.emitGate(CANVAS.CX, CANVAS.CY, this.currentPhase);
      this.onStateChange({
        elapsedMs:    0,
        combo:        0,
        coinScore:    0,
        missCount:    0,
        phase:        this.currentPhase,
        phaseChanged: this.currentPhase,
          countdown:    { active: false, label: '', timer: 0 },
      });
      return;
    }

    if (changed) {
      this.onStateChange({
        elapsedMs:    0,
        combo:        0,
        coinScore:    0,
        missCount:    0,
        phase:        this.currentPhase,
        phaseChanged: null,
          countdown:    { active: true, label, timer: this.countdownTimer },
      });
    }
  }

  _update(dt) {
    // 페이즈 전환 체크
    const phaseNow = getPhaseAt(this.elapsedMs);
    if (phaseNow !== this.currentPhase) {
      this._enterPhase(phaseNow);
    }
    // 다음 전환 ≤0.8s 이면 HUD 배너 ON
    this.phaseUpcoming = getUpcomingPhase(this.elapsedMs);

    // 피드백 v4 #3 + v5 #7: 피날레 감지 — 마지막 페이즈 끝 2.5초
    // 피드백 v6: finaleActive sticky — finished 될 때까지 유지 (ResultOverlay 등장 전 공백 방지)
    const lastEnd = PHASE_TIMELINE[PHASE_TIMELINE.length - 1].end;
    const finaleStart = lastEnd - FINALE_DURATION_MS;
    if (this.elapsedMs >= finaleStart) this.finaleActive = true;
    if (this.finaleActive && !this._finaleTriggered) {
      this._finaleTriggered = true;
      // 벽이 계속 스폰되므로 큰 gateEffect 는 방해 → 작은 particle 정도만
      this.particles.emitPass(CANVAS.CX, CANVAS.CY, this.currentPhase);
      this._finaleBurstTimer = 0;
    }
    // 피날레 구간 — 플레이는 계속되므로 파티클 주기만 살짝 빨라짐 (분위기)
    // 더 이상 silence 도 없고 가리는 큰 플래시도 없음
    if (this.finaleActive) {
      this._finaleBurstTimer = (this._finaleBurstTimer ?? 0) + dt;
      if (this._finaleBurstTimer > 0.9) {
        this._finaleBurstTimer = 0;
        // 중앙 ambient 작게 — 플레이어 위치에 표시하면 벽 가림
        this.particles.emitPass(CANVAS.CX, CANVAS.CY, this.currentPhase);
      }
    }

    const cfg = PHASE[this.currentPhase];

    // 플레이어 회전 — 현재 페이즈 속도 사용
    updatePlayer(this.player, this.input, cfg.rotSpeed, dt);

    // 활성 벽 수집 + 각 벽은 자신이 생성된 페이즈의 wallSpeed 로 shrink
    const active = this._collectActiveWalls();
    updateWalls(active, dt);

    // B1: 대시 — 가장 가까이 온 벽의 가까운 gap center 로 플레이어 각도 스냅
    if (this.dashRequested && this.player.dashCooldown <= 0 && !this.player.isInvincible) {
      this._tryDash(active);
    }
    this.dashRequested = false;

    // 카메라 회전 (페이즈 config 의 camRotDir / camSpdMul 사용)
    this.cameraRot += this.cameraRotSpeed * (cfg.camRotDir ?? 1) * (cfg.camSpdMul ?? 1) * dt;

    // 충돌 + 통과 — wall spawn(_collectActiveWalls)이 _musicalElapsedMs 기반이므로
    // gap 회전 시각도 같은 음악 시계로 일관해야 audio decode 지연(50~200ms) 무관하게 비트와 정렬.
    // (이전엔 game clock과 음악 clock이 섞여 비트 어긋남 가능)
    const tForCollision = this._musicalElapsedMs();
    checkCollisions(this.player, active, tForCollision,
      () => this._onHit(),
      (wall, closeCall) => this._onPass(wall, closeCall),
    );

    // 파티클
    this.particles.update(dt);
    this.particles.updateAmbient(dt, this.currentPhase, CANVAS.W, CANVAS.H);

    // 쉐이크 감쇠
    if (this.shake.timer > 0) {
      this.shake.timer -= dt;
      const m = this.shake.intensity * (this.shake.timer / 0.25);
      this.shake.x = (Math.random() * 2 - 1) * m;
      this.shake.y = (Math.random() * 2 - 1) * m;
    } else {
      this.shake.x = 0; this.shake.y = 0;
    }

    // 게이트 이펙트 감쇠
    if (this.gateEffect) {
      this.gateEffect.timer -= dt;
      this.gateEffect.alpha = Math.max(0, this.gateEffect.timer / 0.6);
      if (this.gateEffect.timer <= 0) this.gateEffect = null;
    }

    // C3: 놓친 gap 하이라이트 감쇠
    if (this.missHint) {
      this.missHint.timer -= dt;
      if (this.missHint.timer <= 0) this.missHint = null;
    }
    // close-call ring 감쇠
    if (this.closeCallFx) {
      this.closeCallFx.timer -= dt;
      if (this.closeCallFx.timer <= 0) this.closeCallFx = null;
    }

    // 폴리곤 morph 애니메이션 — 0.5s 총, 0.25s 시점에서 n 교체
    if (this.polyTransition) {
      this.polyTransition.timer -= dt;
      if (!this.polyTransition.half && this.polyTransition.timer <= 0.25) {
        this.polygonN = this.polyTransition.toN;
        this.polyTransition.half = true;
      }
      if (this.polyTransition.timer <= 0) this.polyTransition = null;
    }

    // 타임오버 — 피드백: 종료 플로우가 안 돌아간다는 보고 → 로그 추가 + 명시적 finished guard
    if (!this.finished && this.elapsedMs >= DIFF.DURATION) {
      if (import.meta.env?.DEV) {
        console.info('[GameEngine] clear condition hit — calling _finish', {
          elapsedMs: this.elapsedMs, combo: this.score.combo,
          phaseClears: this.phaseClears?.length ?? 0,
        });
      }
      this._finish('cleared');
    }

    this._syncState();
  }

  _spawnTransitionWave(name) {
    const cfg = PHASE[name];
    const idx = PHASE_TIMELINE.findIndex(p => p.name === name);
    if (idx < 0) return;
    const baseT = PHASE_TIMELINE[idx].start;
    // 플레이어 현재 각도 기준으로 ±staggered — close-call 도전 유도
    for (let k = 0; k < TRANSITION_WAVE.WALL_COUNT; k++) {
      const spawnTime = baseT + k * TRANSITION_WAVE.INTERVAL_MS;
      const rot = this.player.angle + (k - 1) * 0.24;
      const gapW = cfg.gapWidth * TRANSITION_WAVE.GAP_MUL;
      this.allWalls.push({
        spawnTime,
        phase: name,
        n: cfg.n,
        rotation: rot,
        gaps: [{ centerAngle: rot, width: gapW }],
        consumed: false,
        isTransitionWave: true,
      });
    }
    this.allWalls.sort((a, b) => a.spawnTime - b.spawnTime);
    // 1s 무적 — 웨이브 내에서 close-call 연습 기회
    this.player.isInvincible = true;
    this.player.invincibleTimer = TRANSITION_WAVE.INVULN_MS / 1000;
    this.player.blinkTimer = 0;
  }

  _tryDash(active) {
    // 아직 플레이어를 지나가지 않았고 가장 가까이 온 벽을 타겟팅
    const threats = active
      .filter(w => !w.consumed && w.radius > PLAYER.R - WALL.THICKNESS)
      .sort((a, b) => a.radius - b.radius);
    if (threats.length === 0) return;                    // 벽 없으면 쿨다운 소비 안함
    const w = threats[0];
    let bestCenter = null, bestDiff = Infinity;
    for (const g of w.gaps) {
      if (g.decorative) continue;
      const c = gapCenterNow(w, g, this._musicalElapsedMs());
      const d = Math.abs(normAngle(c - this.player.angle));
      if (d < bestDiff) { bestDiff = d; bestCenter = c; }
    }
    if (bestCenter == null) return;
    if (bestDiff < DASH.MIN_ANGLE) return;               // 이미 정렬됨 — 대시 무의미, 쿨다운 안씀
    this.player.angle = bestCenter;
    this.player.dashCooldown = DASH.COOLDOWN;
    // 대시 이펙트 — 플레이어 위치에 gate-burst
    const px = CANVAS.CX + Math.cos(bestCenter) * PLAYER.R;
    const py = CANVAS.CY + Math.sin(bestCenter) * PLAYER.R;
    this.particles.emitGate(px, py, this.currentPhase);
    this.shake.timer = 0.12; this.shake.intensity = 3;
  }

  /**
   * Wall spawn / telegraph 동기에 사용되는 "음악 정렬된" 경과 시간 (ms).
   * 음악이 재생 중이면 audio.currentTime 기반으로 보정 (decode 지연/드리프트 흡수).
   * 음악 미재생/일시정지 상태면 게임 시계 fallback.
   */
  _musicalElapsedMs() {
    const audioPhaseSec = this.audio?.getPhaseAudioElapsedSec();
    if (audioPhaseSec == null) return this.elapsedMs;
    return this._phaseStartElapsedMs + audioPhaseSec * 1000;
  }

  _collectActiveWalls() {
    const t = this._musicalElapsedMs();
    const out = [];
    for (const w of this.allWalls) {
      if (w.spawnTime > t) break;
      // 최초 visible 진입 시 경과 시간만큼 이미 shrink 되었는지 갱신
      if (!w._initialized) {
        const dtSinceSpawn = (t - w.spawnTime) / 1000;
        const cfg = PHASE[w.phase];
        w.radius = WALL.SPAWN_R - cfg.wallSpeed * dtSinceSpawn;
        w._initialized = true;
      }
      if (w.radius > WALL.DESPAWN_R) out.push(w);
    }
    return out;
  }

  // C1: spawn 전 TELEGRAPH.LEAD_MS 동안 미리 예고. progress 0→1
  _collectTelegraphs() {
    const lead = TELEGRAPH.LEAD_MS;
    const t = this._musicalElapsedMs();
    const out = [];
    for (const w of this.allWalls) {
      if (w.spawnTime > t + lead) break;
      if (w.spawnTime <= t) continue;
      const progress = 1 - (w.spawnTime - t) / lead;
      out.push({ wall: w, progress });
    }
    return out;
  }

  _enterPhase(name) {
    // D1: 이전 페이즈 clean clear 판정 — 이 페이즈 진입 전에 미스 baseline 비교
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
    this._phaseStartElapsedMs = this.elapsedMs;  // 음악 시계 anchor

    const fromN = this.polygonN;
    const toN   = PHASE[name].n;
    this.currentPhase = name;
    this.audio?.playPhase(name);
    this.sound.play('phase_transition');
    // 피드백 #6: 전환 이펙트 완화 — morph/flash 짧게, shake 약하게
    this.polyTransition = { timer: 0.5, fromN, toN, half: false };
    // snappier 전환 — 미니게임 flow: 과도한 연출 제거
    this.gateEffect   = { phase: name, alpha: 0.55, timer: 0.3 };
    this.particles.emitGate(CANVAS.CX, CANVAS.CY, name);
    this.shake.timer = 0.10;
    this.shake.intensity = 1.8;

    // D2: 전환 보너스 웨이브 — 새 페이즈 시작 1s 동안 빠른 벽 3개 + 플레이어 무적
    this._spawnTransitionWave(name);
    this.onStateChange({
      elapsedMs:    this.elapsedMs,
      combo:        this.score.combo,
      coinScore:    this.score.coinScore,
      missCount:    this.score.missCount,
      phase:        this.currentPhase,
      phaseChanged: name,
      countdown:    { active: false, label: '', timer: 0 },
    });
  }

  _onHit() {
    onHit(this.score);
    this.sound.play('hit');
    this.player.isInvincible = true;
    this.player.invincibleTimer = SCORE.INVINCIBLE_DUR;
    this.player.blinkTimer = 0;
    // 강한 피격 피드백 — 미니게임 flow 에서 실패 명확히 체감
    this.shake.timer = 0.30;
    this.shake.intensity = 12;
    // 파티클 위치 = 플레이어 현재 위치
    const ang = this.player.angle;
    const px = CANVAS.CX + Math.cos(ang) * PLAYER.R;
    const py = CANVAS.CY + Math.sin(ang) * PLAYER.R;
    this.particles.emitHit(px, py, this.currentPhase);

    // C3: 피격 원인 벽의 가장 가까운 gap center 를 기억 → 0.6s 동안 하이라이트
    const active = this._collectActiveWalls();
    const threat = active
      .filter(w => !w.consumed
                && w.radius < PLAYER.R + 40
                && w.radius > PLAYER.R - 40)
      .sort((a, b) => Math.abs(a.radius - PLAYER.R) - Math.abs(b.radius - PLAYER.R))[0];
    if (threat) {
      let bestCenter = null, minDiff = Infinity;
      for (const g of threat.gaps) {
        if (g.decorative) continue;
        const c = gapCenterNow(threat, g, this.elapsedMs);
        const d = Math.abs(normAngle(c - this.player.angle));
        if (d < minDiff) { minDiff = d; bestCenter = c; }
      }
      if (bestCenter !== null) {
        this.missHint = {
          angle:    bestCenter,
          radius:   PLAYER.R,
          timer:    0.6,
          maxTimer: 0.6,
        };
      }
    }
  }

  _onPass(wall, closeCall) {
    const milestone = onWallPassed(this.score, closeCall);
    const ang = this.player.angle;
    const px = CANVAS.CX + Math.cos(ang) * PLAYER.R;
    const py = CANVAS.CY + Math.sin(ang) * PLAYER.R;
    this.particles.emitPass(px, py, this.currentPhase);
    if (closeCall) {
      // close-call — 엣지 스쳐 통과. 시각 보상을 명확하게
      this.sound.play('close_call');
      this.particles.emitGate(px, py, this.currentPhase);
      this.particles.emitTextPopup(px, py - 18, 'NEAR!', '#ffe080', 18);
      // 커서 위치에 잠깐 링 펄스 — Renderer 가 참조
      this.closeCallFx = { x: px, y: py, timer: 0.45, maxTimer: 0.45 };
      this.shake.timer = 0.08; this.shake.intensity = 2.5;
    } else {
      this.sound.play('pass');
    }
    if (milestone) {
      this._milestoneTick += 1;
      this._lastMilestone = { ...milestone, tick: this._milestoneTick };
      this.sound.play('milestone');
      this.particles.emitGate(CANVAS.CX, CANVAS.CY, this.currentPhase);
      this.shake.timer = 0.2; this.shake.intensity = 6;
    }
    void wall;
  }

  _finish(reason) {
    if (this.finished) return;
    this.finished = true;
    this.sound.play('clear');
    // D1: 마지막 페이즈(EDM) 는 전환 없음 — 여기서 clean clear 체크
    if (reason === 'cleared' && this.score.missCount === this._phaseStartMissCount) {
      const bonus = PHASE_CLEAR_BONUS[this.currentPhase] ?? 0;
      if (bonus > 0) {
        this.score.coinScore += bonus;
        this.phaseClears.push({ phase: this.currentPhase, bonus });
      }
    }
    cancelAnimationFrame(this.rafId);
    this.audio?.stop();
    const payload = toPayload(this.score, this.seed, this.roomId, this.userId, reason);
    payload.phaseClears = this.phaseClears;
    if (import.meta.env?.DEV) {
      console.info('[GameEngine] _finish — dispatching payload to onFinish', payload);
    }

    // 피드백: 마지막에 갑자기 결과창 뜨는 이상함 해소
    // _finish 직후 victoryActive=true 로 HUD 에 "✦ 생존 ✦" 큰 배너 1.4s 노출
    // 그 동안 파티클 축하 + 약한 shake, 그 다음 ResultOverlay
    this.onStateChange({
      elapsedMs:       this.elapsedMs,
      combo:           this.score.combo,
      coinScore:       this.score.coinScore,
      missCount:       this.score.missCount,
      closeCallCount:  this.score.closeCallCount,
      phase:           this.currentPhase,
      phaseChanged:    null,
      phaseUpcoming:   null,
      paused:          false,
      milestoneEvent:  this._lastMilestone,
      finaleActive:    false,
      victoryActive:   true,
      dashCooldown:    0,
      dashMax:         DASH.COOLDOWN,
      boosting:        false,
      phaseClearEvent: this._phaseClearEvent,
      countdown:       { active: false, label: '', timer: 0 },
    });
    // 축하 파티클 연속 burst + 강한 flash
    const pA = this.player.angle;
    const px = CANVAS.CX + Math.cos(pA) * PLAYER.R;
    const py = CANVAS.CY + Math.sin(pA) * PLAYER.R;
    this.particles.emitGate(CANVAS.CX, CANVAS.CY, this.currentPhase);
    this.particles.emitGate(px, py, this.currentPhase);
    this.gateEffect = { phase: this.currentPhase, alpha: 1.0, timer: 0.7 };
    this.shake.timer = 0.2; this.shake.intensity = 6;

    // tracked timer — destroy() 시 clear되어 unmount 후 onFinish 발화 race 차단.
    this._finishTimer = setTimeout(() => {
      this._finishTimer = null;
      try {
        this.onFinish(payload);
      } catch (e) {
        console.error('[GameEngine] onFinish threw', e);
      }
    }, FINISH.RESULT_DELAY * 1000);
  }

  _render() {
    // morph 단계 계산 — 전반 0.25s: fromN 축소(1→0), 후반 0.25s: toN 확대(0→1)
    let coreN = this.polygonN;
    let coreScale = 1;
    if (this.polyTransition) {
      const t = this.polyTransition.timer;
      if (t > 0.25) {
        coreN = this.polyTransition.fromN;
        coreScale = (t - 0.25) / 0.25;       // 1 → 0
      } else {
        coreN = this.polyTransition.toN;
        coreScale = 1 - t / 0.25;            // 0 → 1
      }
    }
    render(this.ctx, {
      player:     this.player,
      combo:      this.score.combo,
      walls:      this._collectActiveWalls(),
      telegraphs: this._collectTelegraphs(),
      missHint:   this.missHint,
      closeCallFx: this.closeCallFx,
      phase:      this.currentPhase,
      polygonN:   coreN,
      coreScale,
      cameraRot:  this.cameraRot,
      elapsedMs:  this.elapsedMs,
      gateEffect: this.gateEffect,
      shake:      this.shake,
      particles:  this.particles,
    }, this.sprites);
  }

  _bindInput() {
    this._onKeyDown = (e) => {
      // 첫 키 입력에서 audio context 활성화 (브라우저 autoplay 정책)
      this.sound.unlock();
      if (e.code === 'ArrowLeft'  || e.code === 'KeyA') { e.preventDefault(); this.input.left  = true; }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); this.input.right = true; }
      if (e.code === 'ShiftLeft'  || e.code === 'ShiftRight') this.input.boost = true;
      if (e.code === 'Space') {
        e.preventDefault();
        // B1: 첫 누름 때만 dash 요청 (auto-repeat 방지)
        if (!e.repeat) this.dashRequested = true;
      }
      if (e.code === 'Escape' || e.code === 'KeyP')      { e.preventDefault(); this.togglePause(); }
    };
    this._onKeyUp = (e) => {
      if (e.code === 'ArrowLeft'  || e.code === 'KeyA') this.input.left  = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.input.right = false;
      if (e.code === 'ShiftLeft'  || e.code === 'ShiftRight') this.input.boost = false;
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup',   this._onKeyUp);
  }

  _unbindInput() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup',   this._onKeyUp);
  }

  _lastSync = 0;
  _syncState() {
    const now = performance.now();
    const hasMilestone = this._lastMilestone && this._lastMilestone.tick !== this._lastSentMilestoneTick;
    // 마일스톤은 즉시 emit, 그 외엔 100ms throttle
    if (!hasMilestone && now - this._lastSync < 100) return;
    this._lastSync = now;
    if (hasMilestone) this._lastSentMilestoneTick = this._lastMilestone.tick;
    this.onStateChange({
      elapsedMs:       this.elapsedMs,
      combo:           this.score.combo,
      coinScore:       this.score.coinScore,
      missCount:       this.score.missCount,
      closeCallCount:  this.score.closeCallCount,
      phase:           this.currentPhase,
      phaseChanged:    null,
      phaseUpcoming:   this.phaseUpcoming,
      paused:          this.isPaused,
      milestoneEvent:  this._lastMilestone,
      finaleActive:    this.finaleActive,
      dashCooldown:    this.player.dashCooldown,
      dashMax:         DASH.COOLDOWN,
      boosting:        !!this.player.boosting,
      phaseClearEvent: this._phaseClearEvent,
      countdown:       { active: false, label: '', timer: 0 },
    });
  }

  togglePause() {
    if (!this.isPlaying || this.finished) return;
    this.isPaused = !this.isPaused;
    // lastTime 은 _loop 매 프레임 갱신되므로 unpause 시 dt 폭증 없음 — 별도 처리 불필요
    this.onStateChange({
      elapsedMs:       this.elapsedMs,
      combo:            this.score.combo,
      coinScore:        this.score.coinScore,
      missCount:        this.score.missCount,
      closeCallCount:   this.score.closeCallCount,
      phase:            this.currentPhase,
      phaseChanged:     null,
      phaseUpcoming:    this.phaseUpcoming,
      paused:           this.isPaused,
      milestoneEvent:   this._lastMilestone,
      countdown:        { active: false, label: '', timer: 0 },
    });
  }
}

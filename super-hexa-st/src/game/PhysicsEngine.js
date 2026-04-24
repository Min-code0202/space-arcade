import { SCORE, PHASE, PLAYER, BOOST } from './constants.js';

export function createPlayer() {
  return {
    angle:           -Math.PI / 2,    // 12시 방향 시작
    vAngle:          0,               // 현재 각속도
    isInvincible:    false,
    invincibleTimer: 0,
    blinkTimer:      0,
    visible:         true,
    trail:           [],              // [{ angle, age }]  age 는 0 → TRAIL_LEN*TRAIL_DT 로 증가
    _trailTimer:     0,
    dashCooldown:    0,               // B1: Space 대시 쿨다운 (s)
    boosting:        false,           // B2: Shift 가속 상태 (HUD 피드백용)
  };
}

// ── 플레이어 회전 ─────────────────────────────────
// input: { left, right, boost } bool
// rotSpeed: rad/s (현재 페이즈 값). boost=true 면 BOOST.MUL 배 가속
export function updatePlayer(player, input, rotSpeed, dt) {
  const speed = input.boost ? rotSpeed * BOOST.MUL : rotSpeed;
  player.boosting = !!input.boost && (input.left || input.right);
  let v = 0;
  if (input.left)  v -= speed;
  if (input.right) v += speed;
  player.vAngle = v;
  player.angle += v * dt;

  if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);

  // 잔상 샘플링 — 일정 주기로 현재 angle 을 trail 에 push
  player._trailTimer += dt;
  for (const t of player.trail) t.age += dt;
  if (player._trailTimer >= PLAYER.TRAIL_DT) {
    player._trailTimer = 0;
    player.trail.unshift({ angle: player.angle, age: 0 });
    const maxSamples = PLAYER.TRAIL_LEN;
    if (player.trail.length > maxSamples) player.trail.length = maxSamples;
  }

  // 무적 타이머 감소
  if (player.isInvincible) {
    player.invincibleTimer -= dt;
    player.blinkTimer += dt;
    player.visible = Math.floor(player.blinkTimer / SCORE.BLINK_INTERVAL) % 2 === 0;
    if (player.invincibleTimer <= 0) {
      player.isInvincible = false;
      player.visible = true;
      player.blinkTimer = 0;
    }
  }
}

// ── 벽 radial shrink ───────────────────────────────
// 각 벽은 자신이 생성된 페이즈의 wallSpeed 를 사용 (페이즈 전환 시 속도 뒤섞임 방지)
export function updateWalls(walls, dt) {
  for (const w of walls) {
    const speed = PHASE[w.phase]?.wallSpeed ?? 200;
    w.radius -= speed * dt;
  }
}

// collectActiveWalls 는 GameEngine 내부에서 직접 처리 (페이즈별 wallSpeed 참조 필요)

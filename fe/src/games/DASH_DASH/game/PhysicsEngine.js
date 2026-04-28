import { PHYS, CANVAS, ASSET } from './constants.js';

// 피드백 #3: 공중에서 Space 를 눌러도 착지 직후 소비되도록 jump buffer 윈도우
const JUMP_BUFFER = 0.15;   // s — 연타 꼬임 방지

export function createPlayer() {
  return {
    x:            CANVAS.PLAYER_X,
    y:            CANVAS.FLOOR_Y - ASSET.PLAYER.H,
    vy:           0,
    prevY:        CANVAS.FLOOR_Y - ASSET.PLAYER.H,
    isGrounded:   false,
    prevGrounded: false,
    mode:         'NORMAL',   // 'NORMAL' | 'FLIGHT' | 'FLIP'
    gravDir:      1,
    flightDir:    -1,          // FLIGHT 모드 현재 y 이동 방향 (-1 상승 / +1 하강)

    // 스프라이트 상태: 'run' | 'jump' | 'fall' | 'land' | 'flight'
    state:        'run',
    landTimer:    0,

    jumpBuffer:   0,           // 공중에서 누른 Space — 착지 즉시 소비

    isInvincible:    false,
    invincibleTimer: 0,
    blinkTimer:      0,
    visible:         true,
  };
}

export function updatePlayer(player, input, dt) {
  player.prevY        = player.y;
  player.prevGrounded = player.isGrounded;

  // Jump buffer 윈도우 — 공중에서 Space 눌러도 착지 즉시 소비 (연타 보정)
  if (input.jumpJustPressed) player.jumpBuffer = JUMP_BUFFER;
  else if (player.jumpBuffer > 0) player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);

  switch (player.mode) {
    case 'NORMAL': updateNormal(player, input, dt); break;
    case 'FLIP':   updateFlip(player, input, dt);   break;
    case 'FLIGHT': updateFlight(player, input, dt); break;
  }

  updateInvincible(player, dt);
}

// ── 모드별 물리 ────────────────────────────────────

function updateNormal(player, input, dt) {
  if (player.isGrounded && (input.jump || player.jumpBuffer > 0)) {
    player.vy = PHYS.JUMP_FORCE;
    player.isGrounded = false;
    player.jumpBuffer = 0;
  }
  player.vy += PHYS.GRAVITY * dt;
  player.vy  = Math.min(player.vy, PHYS.MAX_FALL);
  player.y  += player.vy * dt;

  if (player.y >= CANVAS.FLOOR_Y - ASSET.PLAYER.H) {
    player.y   = CANVAS.FLOOR_Y - ASSET.PLAYER.H;
    player.vy  = 0;
    player.isGrounded = true;
  }

  _updateStateNormal(player, dt);
}

function updateFlip(player, input, dt) {
  if (player.isGrounded && (input.jump || player.jumpBuffer > 0)) {
    player.vy = PHYS.JUMP_FLIP;
    player.isGrounded = false;
    player.jumpBuffer = 0;
  }
  player.vy += PHYS.GRAVITY_FLIP * dt;
  player.vy  = Math.max(player.vy, PHYS.MAX_RISE);
  player.y  += player.vy * dt;

  if (player.y <= CANVAS.CEIL_Y) {
    player.y   = CANVAS.CEIL_Y;
    player.vy  = 0;
    player.isGrounded = true;
  }

  _updateStateFlip(player, dt);
}

function updateFlight(player, input, dt) {
  // TOGGLE-STYLE: Space 엣지 입력마다 방향만 반전. 방향은 지속적으로 유지되어 계속 상승/하강.
  if (input.jumpJustPressed) {
    player.flightDir = -player.flightDir;
  }
  player.vy = player.flightDir * PHYS.FLIGHT_SPEED;
  player.y += player.vy * dt;

  // 천장/바닥 경계 클램프
  player.y = Math.max(CANVAS.CEIL_Y, Math.min(player.y, CANVAS.FLOOR_Y - ASSET.PLAYER.H));

  player.state = 'flight';
}

// ── 스프라이트 상태 갱신 ───────────────────────────

function _updateStateNormal(player, dt) {
  if (!player.prevGrounded && player.isGrounded) player.landTimer = 0.12;

  if (player.landTimer > 0) {
    player.landTimer -= dt;
    player.state = 'land';
  } else if (player.isGrounded) {
    player.state = 'run';
  } else if (player.vy < 0) {
    player.state = 'jump';
  } else {
    player.state = 'fall';
  }
}

function _updateStateFlip(player, dt) {
  if (!player.prevGrounded && player.isGrounded) player.landTimer = 0.12;

  if (player.landTimer > 0) {
    player.landTimer -= dt;
    player.state = 'land';
  } else if (player.isGrounded) {
    player.state = 'run';
  } else {
    player.state = 'jump';
  }
}

// ── 발판 착지 ──────────────────────────────────────

// NORMAL: 블록 윗면(top) 위에 선다
export function landOnPlatform(player, platformTopY) {
  if (!player.prevGrounded) player.landTimer = 0.12;
  player.y          = platformTopY - ASSET.PLAYER.H;
  player.vy         = 0;
  player.isGrounded = true;
}

// FLIP: 블록 아랫면(bottom) 위에 (거꾸로) 선다 — 플레이어 top = 블록 bottom
export function landOnPlatformBottom(player, platformBottomY) {
  if (!player.prevGrounded) player.landTimer = 0.12;
  player.y          = platformBottomY;
  player.vy         = 0;
  player.isGrounded = true;
}

// ── 모드 전환 ──────────────────────────────────────

export function enterFlight(player) {
  player.mode       = 'FLIGHT';
  player.vy         = 0;
  player.flightDir  = -1;          // 기본 상승 시작
  player.isGrounded = false;
  player.state      = 'flight';
  // 중앙에서 시작 (유저 입력 전까지 대칭 반응)
  player.y = Math.floor(CANVAS.CEIL_Y + (CANVAS.FLOOR_Y - CANVAS.CEIL_Y - ASSET.PLAYER.H) / 2);
}

export function exitFlight(player) {
  player.mode       = 'NORMAL';
  player.vy         = 0;
  player.isGrounded = false;
  player.state      = 'fall';
}

export function enterFlip(player) {
  player.mode       = 'FLIP';
  player.gravDir    = -1;
  player.vy         = 0;
  player.y          = CANVAS.CEIL_Y;
  player.isGrounded = true;
  player.state      = 'run';
}

export function exitFlip(player) {
  player.mode       = 'NORMAL';
  player.gravDir    = 1;
  player.vy         = 0;
  player.isGrounded = false;
  player.state      = 'fall';
}

// ── 무적 처리 ──────────────────────────────────────

function updateInvincible(player, dt) {
  if (!player.isInvincible) return;
  player.invincibleTimer -= dt;
  player.blinkTimer      += dt;
  player.visible = Math.floor(player.blinkTimer / 0.1) % 2 === 0;

  if (player.invincibleTimer <= 0) {
    player.isInvincible = false;
    player.visible      = true;
    player.blinkTimer   = 0;
  }
}

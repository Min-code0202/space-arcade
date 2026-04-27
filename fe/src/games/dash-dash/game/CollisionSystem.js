import { ASSET, CANVAS } from './constants.js';
import { landOnPlatform, landOnPlatformBottom } from './PhysicsEngine.js';

const PX = 3;

export function checkCollisions(player, visibleObjects, onHit, onCollectCoin, onPassed) {
  for (const obj of visibleObjects) {
    // ── 코인 ──────────────────────────────────────────
    if (obj.type === 'coin') {
      if (!obj.collected && !player.isInvincible && hitCoin(player, obj)) {
        obj.collected = true;
        onCollectCoin(obj);
      }
      continue;
    }

    if (obj.type === 'finish') {
      if (!obj.isPassed && player.x >= obj.screenX) {
        obj.isPassed = true;
        onPassed('finish', obj);
      }
      continue;
    }

    if (obj.type === 'gate') {
      if (!obj.isPassed && player.x + ASSET.PLAYER.W / 2 >= obj.screenX) {
        obj.isPassed = true;
        onPassed('gate', obj);
      }
      continue;
    }

    // ── NORMAL 바닥 발판 착지 — block 만 ─────
    if (obj.type === 'block' && player.mode === 'NORMAL') {
      if (tryLandOnTop(player, obj)) continue;
    }

    // ── FLIP 천장 발판 착지 — 플레이어가 블록 아랫면에 (거꾸로) 선다
    // 충돌 대신 landing 판정 — block_ceil / stair_set_flip 바닥면에 착지 가능
    if (obj.type === 'block' && player.mode === 'FLIP') {
      if (tryLandOnBottom(player, obj)) continue;
    }

    // moving_platform — 단방향 발판: 위에서만 착지, 옆/아래는 무충돌 (pass-through)
    if (obj.type === 'moving_platform' && player.mode === 'NORMAL') {
      tryLandOnTop(player, obj);
      continue;
    }

    // lava_pit — 플레이어가 pit x 범위에 있고 지상(+근처)이면 피격
    if (obj.type === 'lava_pit') {
      const px   = player.x + PX;
      const prgt = player.x + ASSET.PLAYER.W - PX;
      const pit  = obj.screenX;
      const pitR = obj.screenX + obj.w;
      const playerBottom = player.y + ASSET.PLAYER.H;
      const onFloor = playerBottom >= CANVAS.FLOOR_Y - 2;
      if (!player.isInvincible && onFloor && prgt > pit && px < pitR) {
        onHit();
      }
      // lava_pit는 passed 트리거 (콤보 카운트)
      if (!obj.isPassed && (player.x - PX) > pitR) {
        obj.isPassed = true;
        if (obj.countsAsObstacle !== false) onPassed('obstacle', obj);
      }
      continue;
    }

    // swinging_axe — 동적 위치(xOffset) 반영한 AABB
    if (obj.type === 'swinging_axe') {
      if (!player.isInvincible && hitAABBAxe(player, obj)) onHit();
      if (!obj.isPassed && (player.x - PX) > obj.screenX + obj.w + obj.amplitude) {
        obj.isPassed = true;
        if (obj.countsAsObstacle !== false) onPassed('obstacle', obj);
      }
      continue;
    }

    // 장애물 충돌
    if (!player.isInvincible && (hitAABB(player, obj) || hitSwept(player, obj))) {
      onHit();
    }

    // 통과 판정 — 클러스터 대표만 콤보/N 카운트
    if (!obj.isPassed && (player.x - PX) > obj.screenX + obj.w) {
      obj.isPassed = true;
      if (obj.countsAsObstacle !== false) onPassed('obstacle', obj);
    }
  }
}

// ── 공용 플랫폼 착지 ──────────────────────────────────
function tryLandOnTop(player, obj) {
  const platformTop      = obj.y;
  const playerBottom     = player.y + ASSET.PLAYER.H;
  const playerPrevBottom = player.prevY + ASSET.PLAYER.H;
  const playerLeft       = player.x + PX;
  const playerRight      = player.x + ASSET.PLAYER.W - PX;
  const objLeft          = obj.screenX;
  const objRight         = obj.screenX + obj.w;

  const LAND_TOLERANCE = 6;
  if (playerRight > objLeft && playerLeft < objRight &&
      playerPrevBottom <= platformTop + LAND_TOLERANCE && playerBottom >= platformTop &&
      player.vy >= 0) {
    landOnPlatform(player, platformTop);
    return true;
  }
  return false;
}

// FLIP 모드: 플레이어 머리(top)가 블록 아랫면(bottom)에 붙는 착지
function tryLandOnBottom(player, obj) {
  const platformBottom   = obj.y + obj.h;
  const playerTop        = player.y;
  const playerPrevTop    = player.prevY;
  const playerLeft       = player.x + PX;
  const playerRight      = player.x + ASSET.PLAYER.W - PX;
  const objLeft          = obj.screenX;
  const objRight         = obj.screenX + obj.w;

  const LAND_TOLERANCE = 6;
  if (playerRight > objLeft && playerLeft < objRight &&
      playerPrevTop >= platformBottom - LAND_TOLERANCE && playerTop <= platformBottom &&
      player.vy <= 0) {
    landOnPlatformBottom(player, platformBottom);
    return true;
  }
  return false;
}

// ── AABB ──────────────────────────────────────────

function hitAABB(player, obs) {
  const px = player.x + PX,         py = player.y + PX;
  const pw = ASSET.PLAYER.HIT_W,    ph = ASSET.PLAYER.HIT_H;
  const ox = obs.screenX + (obs.w - obs.hitW) / 2;
  const oy = obs.y       + (obs.h - obs.hitH) / 2;

  return px < ox + obs.hitW  &&
         px + pw > ox        &&
         py < oy + obs.hitH  &&
         py + ph > oy;
}

// swinging_axe AABB — 진동 xOffset 반영
function hitAABBAxe(player, axe) {
  const px = player.x + PX,         py = player.y + PX;
  const pw = ASSET.PLAYER.HIT_W,    ph = ASSET.PLAYER.HIT_H;
  const axeCenterScreenX = axe.screenX + axe.w / 2 + (axe.xOffset ?? 0);
  const ox = axeCenterScreenX - axe.hitW / 2;
  const oy = axe.y + (axe.h - axe.hitH) / 2;
  return px < ox + axe.hitW  &&
         px + pw > ox        &&
         py < oy + axe.hitH  &&
         py + ph > oy;
}

function hitSwept(player, obs) {
  const ox     = obs.screenX + (obs.w - obs.hitW) / 2;
  const oxR    = ox + obs.hitW;
  const pL     = player.x + PX;
  const pR     = player.x + ASSET.PLAYER.HIT_W;

  if (pR < ox || pL > oxR) return false;

  const obsTop = obs.y + (obs.h - obs.hitH) / 2;
  const obsBot = obsTop + obs.hitH;
  const minY   = Math.min(player.prevY, player.y) + PX;
  const maxY   = Math.max(player.prevY, player.y) + ASSET.PLAYER.HIT_H;

  return maxY > obsTop && minY < obsBot;
}

function hitCoin(player, coin) {
  return player.x < coin.screenX + coin.w &&
         player.x + ASSET.PLAYER.W > coin.screenX &&
         player.y < coin.y + coin.h &&
         player.y + ASSET.PLAYER.H > coin.y;
}

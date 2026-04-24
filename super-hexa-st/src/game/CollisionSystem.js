import { PLAYER, WALL, CLOSE_CALL_EDGE, CLOSING_GAP } from './constants.js';
import { normAngle, effectiveGapWidth, gapCenterNow, wallRotationNow } from './PolygonGeometry.js';

// 폴리곤 벽의 경우 wall.radius 는 apothem (중심→변 중점).
// 플레이어 각도에서의 벽 front/back 거리는 apothem / cos(α) — α 는 slice 중심으로부터 각 offset.
// swing 으로 wall.rotation 이 시간에 따라 shift — elapsedMs 받아 계산
function wallBandAtAngle(wall, playerAngle, elapsedMs) {
  if (!Number.isFinite(wall.n)) {
    return { wMin: wall.radius, wMax: wall.radius + WALL.THICKNESS };
  }
  const step = 2 * Math.PI / wall.n;
  const rot  = wallRotationNow(wall, elapsedMs);
  const rel = normAngle(playerAngle - rot);
  const sliceIdx = Math.round(rel / step);
  let alpha = Math.abs(normAngle(rel - sliceIdx * step));
  alpha = Math.min(alpha, step / 2);
  const k = 1 / Math.cos(alpha);
  return {
    wMin: wall.radius * k,
    wMax: (wall.radius + WALL.THICKNESS) * k,
  };
}

// ── 극좌표 AABB 유사 충돌 ──────────────────────────
// 1) radial overlap: band 가 PLAYER.R 포함하는가
// 2) angular clear: player.angle 이 어느 gap arc 안에 있는가 (swing 반영)
export function checkCollisions(player, activeWalls, elapsedMs, onHit, onPass) {
  if (player.isInvincible) {
    for (const w of activeWalls) {
      maybeMarkPassed(player, w, elapsedMs, onPass);
    }
    return;
  }

  const halfHit = PLAYER.HITBOX;
  const rMin = PLAYER.R - halfHit;
  const rMax = PLAYER.R + halfHit;

  for (const w of activeWalls) {
    const { wMin, wMax } = wallBandAtAngle(w, player.angle, elapsedMs);

    if (wMax < rMin || wMin > rMax) {
      maybeMarkPassed(player, w, elapsedMs, onPass);
      continue;
    }

    if (isPlayerInGap(player.angle, w, elapsedMs)) {
      maybeMarkPassed(player, w, elapsedMs, onPass);
      continue;
    }

    onHit();
    return;
  }
}

function isPlayerInGap(playerAngle, wall, elapsedMs) {
  for (const g of wall.gaps) {
    if (g.decorative) continue;
    const w = effectiveGapWidth(wall, g, WALL.SPAWN_R, PLAYER.R,
                                 CLOSING_GAP.START_MUL, CLOSING_GAP.END_MUL);
    const center = gapCenterNow(wall, g, elapsedMs);
    const d = Math.abs(normAngle(playerAngle - center));
    if (d <= w / 2) return true;
  }
  return false;
}

function maybeMarkPassed(player, wall, elapsedMs, onPass) {
  if (wall.consumed) return;
  const { wMax } = wallBandAtAngle(wall, player.angle, elapsedMs);
  if (wMax < PLAYER.R - PLAYER.HITBOX) {
    wall.consumed = true;
    let closeCall = false;
    let closestRatio = 0;
    for (const g of wall.gaps) {
      if (g.decorative) continue;
      const w = effectiveGapWidth(wall, g, WALL.SPAWN_R, PLAYER.R,
                                   CLOSING_GAP.START_MUL, CLOSING_GAP.END_MUL);
      const center = gapCenterNow(wall, g, elapsedMs);
      const d = Math.abs(normAngle(player.angle - center));
      const ratio = d / (w / 2);
      if (ratio <= 1 && ratio > closestRatio) closestRatio = ratio;
    }
    if (closestRatio >= CLOSE_CALL_EDGE) closeCall = true;
    onPass(wall, closeCall);
  }
}

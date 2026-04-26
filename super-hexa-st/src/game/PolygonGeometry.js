// ── 정다각형 꼭짓점 계산 ───────────────────────────
// n: 변의 수 (Infinity 이면 원 — 꼭짓점 개념 없음)
// rot: 폴리곤 자체 회전 (rad)
// r:   외접 반지름
// return: [{x, y}, ...] 또는 null (원인 경우)
export function polygonVertices(n, rot, r, cx, cy) {
  if (!Number.isFinite(n)) return null;
  const out = [];
  const step = (2 * Math.PI) / n;
  // 꼭짓점 하나를 "위"에 오게 하기 위해 -π/2 보정
  const base = rot - Math.PI / 2;
  for (let i = 0; i < n; i++) {
    const a = base + i * step;
    out.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return out;
}

// ── 슬라이스 각도 계산 ─────────────────────────────
// n각형의 i번째 슬라이스 (변) 의 "중심각" 리턴 (rad)
export function sliceCenterAngle(n, i, rot = 0) {
  if (!Number.isFinite(n)) return i;   // 원은 의미 없음
  const step = (2 * Math.PI) / n;
  return rot + i * step;
}

// ── 극좌표 ↔ 직교 변환 ─────────────────────────────
export function polarToCart(angle, radius, cx, cy) {
  return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius };
}

// ── 각도 정규화 ([-π, π]) ──────────────────────────
export function normAngle(a) {
  let x = a % (2 * Math.PI);
  if (x > Math.PI)  x -= 2 * Math.PI;
  if (x < -Math.PI) x += 2 * Math.PI;
  return x;
}

// ── 두 각도 사이 최단 차 ──────────────────────────
export function angleDiff(a, b) {
  return normAngle(a - b);
}

// ── 각도가 arc(gap) 범위 안에 있는지 ────────────────
// centerAngle ± width/2 범위
export function isAngleInArc(angle, centerAngle, width) {
  const d = Math.abs(normAngle(angle - centerAngle));
  return d <= width / 2;
}

// ── Closing gap / Pulsing gap 실시간 width 계산 ─────
// - closingGap: radius 가 SPAWN_R → PLAYER_R 로 갈수록 gap width 가 좁아짐 (startMul → endMul)
// - pulsing   : gap width 가 radius 진행도에 따라 sin 으로 ±15% 진동 (ROCK)
// 두 플래그는 동시 적용 가능 (곱셈).
export function effectiveGapWidth(wall, g, spawnR, playerR, startMul, endMul) {
  let mul = 1;
  if (wall.closingGap) {
    const t = Math.min(1, Math.max(0, (spawnR - wall.radius) / (spawnR - playerR)));
    mul *= startMul + (endMul - startMul) * t;
  }
  if (wall.pulsing) {
    const t = Math.min(1, Math.max(0, (spawnR - wall.radius) / (spawnR - playerR)));
    // 피드백: 진폭 0.15 → 0.08 (꾸물꾸물 감각 축소). 2회 진동으로 간결
    mul *= 1 + 0.08 * Math.sin(t * Math.PI * 4);
  }
  return g.width * mul;
}

// ── Jazz swing 공통 오프셋 계산 ─────────────────────
// 핵심: 폴리곤 slice 정렬 유지 위해 gap 과 wall.rotation 을 같은 값으로 shift
export function swingOffset(wall, elapsedMs) {
  if (!wall.swing) return 0;
  const t = (elapsedMs ?? 0) / 1000;
  return wall.swing.amp * Math.sin(wall.swing.freq * t + wall.swing.phase);
}

// 현재 gap 중심 각도 — baseCenter + swingOffset
export function gapCenterNow(wall, gap, elapsedMs) {
  return gap.centerAngle + swingOffset(wall, elapsedMs);
}

// 현재 벽 회전 각도 — baseRotation + swingOffset (폴리곤 slice 흔들림 없이 전체 회전)
export function wallRotationNow(wall, elapsedMs) {
  return wall.rotation + swingOffset(wall, elapsedMs);
}

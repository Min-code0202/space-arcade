import { CANVAS, PLAYER, WALL, CORE, PHASE, CLOSING_GAP, TELEGRAPH } from './constants.js';
import { polygonVertices, polarToCart, effectiveGapWidth, gapCenterNow, wallRotationNow, normAngle } from './PolygonGeometry.js';

const BG_KEY = {
  JAZZ:      'bgJazz',
  CLASSICAL: 'bgClassical',
  HIPHOP:    'bgHiphop',
  ROCK:      'bgRock',
  EDM:       'bgEdm',
};

const CURSOR_KEY = {
  JAZZ:      'cursorJazz',
  CLASSICAL: 'cursorClassical',
  HIPHOP:    'cursorHiphop',
  ROCK:      'cursorRock',
  EDM:       'cursorEdm',
};

// C2: 콤보 등급 → tier 0/1/2/3 + 스타일 룩업
const TIER_STYLE = {
  0: { trailRgb: null,               ringColor: null,       ringAlpha: 0    },
  1: { trailRgb: '255,230,130',      ringColor: '#ffe080',  ringAlpha: 0.55 },  // ×10+ gold
  2: { trailRgb: '255,140,220',      ringColor: '#ff80d8',  ringAlpha: 0.70 },  // ×25+ magenta
  3: { trailRgb: '255,255,255',      ringColor: '#ffffff',  ringAlpha: 0.95 },  // ×50+ white-hot
};
function comboTier(c) {
  if (c >= 50) return 3;
  if (c >= 25) return 2;
  if (c >= 10) return 1;
  return 0;
}

export function render(ctx, state, sprites = {}) {
  const { player, combo = 0, walls, telegraphs, missHint, closeCallFx, phase, cameraRot, elapsedMs, gateEffect, shake, particles, polygonN, coreScale } = state;
  const cfg = PHASE[phase] ?? PHASE.JAZZ;
  const tier = TIER_STYLE[comboTier(combo)];

  // 배경
  drawBackground(ctx, cfg, sprites, phase, elapsedMs);

  // 화면 쉐이크 + 카메라 회전 (중심 기준)
  const sx = shake?.x ?? 0, sy = shake?.y ?? 0;
  ctx.save();
  ctx.translate(CANVAS.CX + sx, CANVAS.CY + sy);
  ctx.rotate(cameraRot);
  ctx.translate(-CANVAS.CX, -CANVAS.CY);

  // 벽 (안쪽부터 바깥 순서로 그리면 z-order 자연스러움 — 멀리 있는 게 뒤)
  // radius 큰 순 정렬 (멀리 있는 벽 먼저)
  const sorted = [...walls].sort((a, b) => b.radius - a.radius);
  for (const w of sorted) drawWall(ctx, w, cfg, elapsedMs);

  // C1: 텔레그래프 — 곧 올 벽 예고 실루엣 (SPAWN_R 바깥)
  if (telegraphs && telegraphs.length > 0) {
    for (const tg of telegraphs) drawTelegraph(ctx, tg.wall, tg.progress, cfg);
  }

  // 중심 폴리곤 (coreScale 반영 — 페이즈 전환 시 morph)
  drawCore(ctx, polygonN, cfg, elapsedMs, coreScale ?? 1);
  // 중앙 마스코트 (우주비행사 오리너구리) — camera rotation 상쇄해서 항상 up 유지
  drawMascot(ctx, cfg, sprites.mascot, elapsedMs, coreScale ?? 1, cameraRot);

  // C3: 피격 시 놓친 gap 위치 — 커서 뒤에 하이라이트 (화살표 + 확장 링)
  if (missHint) drawMissHint(ctx, missHint, player);

  // close-call 성공 시 커서에 확장 링 — 보너스 체감 강화
  if (closeCallFx) drawCloseCallRing(ctx, closeCallFx, cfg);

  // 플레이어 잔상 → 커서 (커서 앞뒤 z-order: 잔상이 뒤)
  drawPlayerTrail(ctx, player, cfg, tier);
  if (player.visible) drawPlayer(ctx, player, phase, sprites, tier, elapsedMs);

  // 파티클 — world 좌표계 (카메라 회전/쉐이크와 동기). emit 은 canvas 중심 상대 좌표.
  if (particles) particles.draw(ctx, sprites);

  ctx.restore();

  // 게이트 플래시
  if (gateEffect) drawGateFlash(ctx, gateEffect, cfg);

  // 비네트
  drawVignette(ctx, cfg);
}

// ── 배경 ─────────────────────────────────────────────
function drawBackground(ctx, cfg, sprites, phase, elapsedMs) {
  const bg = sprites[BG_KEY[phase]];
  ctx.fillStyle = cfg.bg;
  ctx.fillRect(0, 0, CANVAS.W, CANVAS.H);

  if (bg?.complete && bg.naturalWidth > 0) {
    // 피드백 v3 #1: 에셋 16:9 (2230×1254) 확장 완료 → 정상 cover fit
    // 960×540 캔버스와 이미지 비율(≈1.779 vs 1.778) 거의 일치. 잘림 최소.
    const scale = Math.max(CANVAS.W / bg.naturalWidth, CANVAS.H / bg.naturalHeight);
    const w = bg.naturalWidth * scale;
    const h = bg.naturalHeight * scale;
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.drawImage(bg, (CANVAS.W - w) / 2, (CANVAS.H - h) / 2, w, h);
    ctx.restore();
  } else {
    // 폴백 — 페이즈 컬러 radial gradient
    const grad = ctx.createRadialGradient(CANVAS.CX, CANVAS.CY, 50, CANVAS.CX, CANVAS.CY, 500);
    grad.addColorStop(0, cfg.aura);
    grad.addColorStop(1, cfg.bg);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS.W, CANVAS.H);
  }

  // 미묘한 호흡 펄스 — 0.04~0.07 범위 (가독성용 최소 디밍)
  const pulse = 0.5 + 0.5 * Math.sin(elapsedMs / 300);
  ctx.fillStyle = `rgba(0,0,0,${0.04 + 0.03 * pulse})`;
  ctx.fillRect(0, 0, CANVAS.W, CANVAS.H);
}

// ── 벽 ─────────────────────────────────────────────
// Filled wedge (도넛 slice) 기반 — gap 제외한 영역을 면으로 채움
// 피드백 #6: 페이즈별 선 아이덴티티
//   Jazz      — 기본 gold + soft amber glow
//   Classical — ivory 코어 + 진한 gold 외곽 글로우
//   Hiphop    — 오렌지 메인 + green/purple offset (그래피티 split-print)
//   Rock      — crimson glow + chrome 코어 gradient
//   EDM       — 화이트 코어 + 마젠타/시안 chromatic aberration
function drawWall(ctx, wall, cfg, elapsedMs) {
  const { radius, gaps, phase } = wall;
  const rIn  = radius;
  const rOut = radius + WALL.THICKNESS;

  const effGaps = gaps.map(g => ({
    centerAngle: gapCenterNow(wall, g, elapsedMs),
    width: effectiveGapWidth(wall, g, WALL.SPAWN_R, PLAYER.R,
                              CLOSING_GAP.START_MUL, CLOSING_GAP.END_MUL),
  }));
  const drawnArcs = subtractGaps(effGaps);

  // Hiphop 그래피티 split-print — 오프셋 축소 (피드백: "떨림" 느낌 완화)
  if (phase === 'HIPHOP') {
    drawOffsetFill(ctx, drawnArcs, rIn, rOut, wall, -0.8, -0.7, 'rgba(72,192,128,0.45)', false, elapsedMs);
    drawOffsetFill(ctx, drawnArcs, rIn, rOut, wall,  0.8,  0.7, 'rgba(128,64,208,0.45)', false, elapsedMs);
  }
  // EDM chromatic aberration — 오프셋 축소
  if (phase === 'EDM') {
    drawOffsetFill(ctx, drawnArcs, rIn, rOut, wall, -1.2, 0, 'rgba(255,64,160,0.70)', true, elapsedMs);
    drawOffsetFill(ctx, drawnArcs, rIn, rOut, wall,  1.2, 0, 'rgba(64,192,255,0.70)', true, elapsedMs);
  }

  // 메인 fill
  const mainColor  = phase === 'EDM' ? '#ffffff' : cfg.wallColor;
  const shadowClr  = phase === 'CLASSICAL' ? 'rgba(200,160,64,0.55)'
                   : phase === 'ROCK'      ? 'rgba(255,64,32,0.55)'
                   : phase === 'HIPHOP'    ? 'rgba(255,160,72,0.35)'  // 오프셋이 대부분 담당
                   : phase === 'EDM'       ? 'rgba(255,255,255,0.45)'
                   : cfg.wallGlow;
  const blur       = phase === 'CLASSICAL' ? 10
                   : phase === 'ROCK'      ? 14
                   : phase === 'EDM'       ? 8
                   : 6;
  ctx.fillStyle = mainColor;
  ctx.shadowColor = shadowClr;
  ctx.shadowBlur = blur;
  for (const arc of drawnArcs) drawWedgeAuto(ctx, rIn, rOut, arc.start, arc.end, wall, elapsedMs);
  ctx.shadowBlur = 0;

  // Rock chrome 코어 스트립 — 중앙에 은빛 얇은 라인
  if (phase === 'ROCK') {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#e8e8f0';
    ctx.lineWidth = 1.2;
    for (const arc of drawnArcs) {
      const midR = (rIn + rOut) / 2;
      if (!Number.isFinite(wall.n)) {
        ctx.beginPath();
        ctx.arc(CANVAS.CX, CANVAS.CY, midR, arc.start, arc.end);
        ctx.stroke();
      }
      // 폴리곤은 highlight 이미 존재 — 생략
    }
    ctx.restore();
  }

  // Decorative (페이크) gap — 시각상 open 이지만 충돌 블록
  // 피드백 #2: 확률↓ + 두께↑ + 색상 톤 다운으로 "여기도 벽" 임을 명확히
  for (const g of gaps) {
    if (!g.decorative) continue;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = cfg.wallColor;
    const a0 = g.centerAngle - g.width / 2;
    const a1 = g.centerAngle + g.width / 2;
    const thin = WALL.THICKNESS * 0.75;
    const r0 = radius + (WALL.THICKNESS - thin) / 2;
    drawWedge(ctx, r0, r0 + thin, a0, a1);
    // 사선 스트라이프 — "이건 진짜 gap 아님" 표시
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = cfg.wallColor;
    ctx.lineWidth = 1.4;
    const steps = 5;
    for (let i = 1; i < steps; i++) {
      const a = a0 + (a1 - a0) * (i / steps);
      ctx.beginPath();
      ctx.moveTo(CANVAS.CX + Math.cos(a) * r0, CANVAS.CY + Math.sin(a) * r0);
      ctx.lineTo(CANVAS.CX + Math.cos(a) * (r0 + thin), CANVAS.CY + Math.sin(a) * (r0 + thin));
      ctx.stroke();
    }
    ctx.restore();
  }

  // 내/외곽 하이라이트 라인 — 페이즈별 색상
  ctx.save();
  if (wall.isTransitionWave) {
    ctx.globalAlpha = 0.85; ctx.lineWidth = 2;   ctx.strokeStyle = '#ffe080';
  } else if (phase === 'CLASSICAL') {
    ctx.globalAlpha = 0.60; ctx.lineWidth = 1.3; ctx.strokeStyle = '#ffe8a0';
  } else if (phase === 'ROCK') {
    ctx.globalAlpha = 0.55; ctx.lineWidth = 1.1; ctx.strokeStyle = '#ffb090';
  } else if (phase === 'EDM') {
    ctx.globalAlpha = 0.65; ctx.lineWidth = 1;   ctx.strokeStyle = '#ffffff';
  } else if (phase === 'HIPHOP') {
    ctx.globalAlpha = 0.40; ctx.lineWidth = 1;   ctx.strokeStyle = '#ffe8b0';
  } else {
    ctx.globalAlpha = 0.35; ctx.lineWidth = 1;   ctx.strokeStyle = '#ffffff';
  }
  drawWallHighlight(ctx, wall, elapsedMs);
  ctx.restore();
}

// ── 오프셋 fill (split-print / chromatic aberration 공용) ─
function drawOffsetFill(ctx, arcs, rIn, rOut, wall, dx, dy, color, additive, elapsedMs) {
  ctx.save();
  ctx.translate(dx, dy);
  if (additive) ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = color;
  for (const arc of arcs) drawWedgeAuto(ctx, rIn, rOut, arc.start, arc.end, wall, elapsedMs);
  ctx.restore();
}

// 하나의 wedge (arc between r_in and r_out, 각도 범위 [a0, a1]) 를 채움 — 원형 벽용
function drawWedge(ctx, rIn, rOut, a0, a1) {
  ctx.beginPath();
  const p0 = polarToCart(a0, rOut, CANVAS.CX, CANVAS.CY);
  ctx.moveTo(p0.x, p0.y);
  ctx.arc(CANVAS.CX, CANVAS.CY, rOut, a0, a1);
  const p1 = polarToCart(a1, rIn, CANVAS.CX, CANVAS.CY);
  ctx.lineTo(p1.x, p1.y);
  ctx.arc(CANVAS.CX, CANVAS.CY, rIn, a1, a0, true);
  ctx.closePath();
  ctx.fill();
}

// 폴리곤 wedge — wall.n 유한이면 각 변을 직선으로. apIn/apOut = apothem (중심→변중점).
// [a0, a1] 범위 내에서 폴리곤 코너를 모두 경유하면서 직선으로 연결.
function drawPolyWedge(ctx, apIn, apOut, a0, a1, n, rotation) {
  const step = 2 * Math.PI / n;
  const cornerK = 1 / Math.cos(step / 2);        // 코너 / apothem 비율

  // 중심으로부터 각도 θ 의 폴리곤 경계까지 거리 (주어진 apothem)
  const rAt = (theta, ap) => {
    const sliceIdx = Math.round((theta - rotation) / step);
    const offset = theta - rotation - sliceIdx * step;
    return ap / Math.cos(offset);
  };
  const pt = (theta, ap) => {
    const r = rAt(theta, ap);
    return { x: CANVAS.CX + Math.cos(theta) * r, y: CANVAS.CY + Math.sin(theta) * r };
  };

  // (a0, a1) 안의 코너들 — 엄격히 내부
  const corners = [];
  const startK = Math.floor((a0 - rotation) / step) - 1;
  const endK   = Math.ceil((a1 - rotation) / step) + 1;
  const EPS = 1e-9;
  for (let k = startK; k <= endK; k++) {
    const cAng = rotation + (k - 0.5) * step;
    if (cAng > a0 + EPS && cAng < a1 - EPS) corners.push(cAng);
  }

  ctx.beginPath();
  // Outer: a0 → corners → a1 (코너들은 cornerRadius 에 위치)
  let p = pt(a0, apOut);
  ctx.moveTo(p.x, p.y);
  const cRout = apOut * cornerK;
  for (const cAng of corners) {
    ctx.lineTo(CANVAS.CX + Math.cos(cAng) * cRout, CANVAS.CY + Math.sin(cAng) * cRout);
  }
  p = pt(a1, apOut);
  ctx.lineTo(p.x, p.y);
  // Inner back
  p = pt(a1, apIn);
  ctx.lineTo(p.x, p.y);
  const cRin = apIn * cornerK;
  for (let j = corners.length - 1; j >= 0; j--) {
    const cAng = corners[j];
    ctx.lineTo(CANVAS.CX + Math.cos(cAng) * cRin, CANVAS.CY + Math.sin(cAng) * cRin);
  }
  p = pt(a0, apIn);
  ctx.lineTo(p.x, p.y);
  ctx.closePath();
  ctx.fill();
}

// n 유한이면 폴리곤, 무한이면 원형 — 공통 엔트리
// polygon 은 wall.rotation 과 swing 적용된 회전 각도 사용
function drawWedgeAuto(ctx, apIn, apOut, a0, a1, wall, elapsedMs) {
  if (!Number.isFinite(wall.n)) {
    drawWedge(ctx, apIn, apOut, a0, a1);
  } else {
    drawPolyWedge(ctx, apIn, apOut, a0, a1, wall.n, wallRotationNow(wall, elapsedMs));
  }
}

function drawWallHighlight(ctx, wall, elapsedMs) {
  const { radius, n, gaps } = wall;
  const rotation = wallRotationNow(wall, elapsedMs);    // swing 적용
  const apOut = radius + WALL.THICKNESS;
  // swing 반영된 gap center 로 arc 계산 (벽 외곽선이 fill 과 어긋나지 않도록)
  const effGaps = gaps.map(g => ({
    centerAngle: gapCenterNow(wall, g, elapsedMs),
    width: g.width,
  }));
  const arcs = subtractGaps(effGaps);
  if (!Number.isFinite(n)) {
    // 원형
    for (const a of arcs) {
      ctx.beginPath();
      ctx.arc(CANVAS.CX, CANVAS.CY, apOut, a.start, a.end);
      ctx.stroke();
    }
    return;
  }
  // 폴리곤 — 각 arc 구간을 a0 → 내부 corners → a1 로 직선 stroke
  const step = 2 * Math.PI / n;
  const cornerK = 1 / Math.cos(step / 2);
  const rAt = (theta) => {
    const sliceIdx = Math.round((theta - rotation) / step);
    const offset = theta - rotation - sliceIdx * step;
    return apOut / Math.cos(offset);
  };
  const EPS = 1e-9;
  for (const arc of arcs) {
    const startK = Math.floor((arc.start - rotation) / step) - 1;
    const endK   = Math.ceil((arc.end - rotation) / step) + 1;
    const corners = [];
    for (let k = startK; k <= endK; k++) {
      const cAng = rotation + (k - 0.5) * step;
      if (cAng > arc.start + EPS && cAng < arc.end - EPS) corners.push(cAng);
    }
    ctx.beginPath();
    let r = rAt(arc.start);
    ctx.moveTo(CANVAS.CX + Math.cos(arc.start) * r, CANVAS.CY + Math.sin(arc.start) * r);
    const cR = apOut * cornerK;
    for (const cAng of corners) {
      ctx.lineTo(CANVAS.CX + Math.cos(cAng) * cR, CANVAS.CY + Math.sin(cAng) * cR);
    }
    r = rAt(arc.end);
    ctx.lineTo(CANVAS.CX + Math.cos(arc.end) * r, CANVAS.CY + Math.sin(arc.end) * r);
    ctx.stroke();
  }
}

// 전체 원(0~2π)에서 gaps 영역을 제외하고 그려질 arc 구간을 반환
function subtractGaps(gaps) {
  // 버그 fix: gap 이 0°/2π 경계를 래핑 (예: center=0, width=90 → [-45,45]) 할 때
  //   이전 구현은 [-45,45] 를 그대로 쓰고 cursor 0 부터 시작 → 뒤쪽 [315,360] 부분을 안 자름
  //   결과: wall 에 소각 조각이 남아 "]" 같은 아티팩트
  //   해결: 래핑 구간을 [s+2π, 2π] + [0, e] 로 분리 후 정렬
  const arcs = [];
  const TWOPI = Math.PI * 2;
  const EPS = 1e-9;

  const intervals = [];
  for (const g of gaps) {
    let c = g.centerAngle % TWOPI;
    if (c < 0) c += TWOPI;
    const half = g.width / 2;
    const s = c - half;
    const e = c + half;
    if (s < 0) {
      intervals.push({ start: s + TWOPI, end: TWOPI });
      if (e > EPS) intervals.push({ start: 0, end: e });
    } else if (e > TWOPI) {
      intervals.push({ start: s, end: TWOPI });
      intervals.push({ start: 0, end: e - TWOPI });
    } else {
      intervals.push({ start: s, end: e });
    }
  }
  intervals.sort((a, b) => a.start - b.start);

  let cursor = 0;
  for (const g of intervals) {
    if (g.start > cursor + EPS) arcs.push({ start: cursor, end: g.start });
    if (g.end > cursor) cursor = g.end;
  }
  if (cursor < TWOPI - EPS) arcs.push({ start: cursor, end: TWOPI });
  return arcs;
}

// ── close-call 성공 링 — 엣지 스쳐 통과 시 커서 주위 확장 링 ────
function drawCloseCallRing(ctx, fx, cfg) {
  const t = fx.timer / fx.maxTimer;           // 1 → 0
  const ringR = 12 + (1 - t) * 36;             // 확장
  const alpha = Math.max(0, t * t);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#ffe080';
  ctx.lineWidth = 2.5;
  ctx.shadowColor = cfg.wallGlow;
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(fx.x, fx.y, ringR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// ── C3: 놓친 gap 위치 하이라이트 ───────────────────
// 피격 지점 → 가까웠던 gap center 로 확장 링 + 화살표
function drawMissHint(ctx, missHint, player) {
  const t = missHint.timer / missHint.maxTimer;         // 1 → 0
  const alpha = Math.max(0, t);
  const { x: gx, y: gy } = polarToCart(missHint.angle, missHint.radius, CANVAS.CX, CANVAS.CY);

  ctx.save();
  ctx.globalAlpha = alpha;
  // 확장 링 — "여기였음" 표시
  const ringR = 10 + (1 - t) * 22;
  ctx.strokeStyle = '#ffe080';
  ctx.lineWidth = 3;
  ctx.shadowColor = '#ffe080';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(gx, gy, ringR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // 플레이어에서 gap center 로 향하는 각도 화살표 라인 (0.5s 간결)
  const { x: px, y: py } = polarToCart(player.angle, PLAYER.R, CANVAS.CX, CANVAS.CY);
  ctx.strokeStyle = 'rgba(255,224,128,0.75)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(gx, gy);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

// ── 텔레그래프 (C1): SPAWN_R 바깥에 곧 올 벽 실루엣 ─
// wall 은 아직 spawn 되지 않은 벽 — radius 는 WALL.SPAWN_R + OFFSET 고정
// progress 0→1 로 alpha 상승 (0.0 → 0.38)
function drawTelegraph(ctx, wall, progress, cfg) {
  const rOut = WALL.SPAWN_R + TELEGRAPH.OFFSET + TELEGRAPH.THICKNESS;
  const rIn  = WALL.SPAWN_R + TELEGRAPH.OFFSET;
  const alpha = 0.38 * Math.min(1, progress * 1.5);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = wall.isTransitionWave ? '#ffe080' : cfg.wallColor;

  // swing 은 spawn 전이라 적용 불필요 — baseCenter 그대로 사용
  const drawnArcs = subtractGaps(wall.gaps.map(g => ({
    centerAngle: g.centerAngle,
    width: g.width,
  })));
  for (const arc of drawnArcs) {
    if (!Number.isFinite(wall.n)) {
      drawWedge(ctx, rIn, rOut, arc.start, arc.end);
    } else {
      drawPolyWedge(ctx, rIn, rOut, arc.start, arc.end, wall.n, wall.rotation);
    }
  }
  ctx.restore();
}

// ── 중심 폴리곤 ────────────────────────────────────
function drawCore(ctx, n, cfg, elapsedMs, scale = 1) {
  if (scale <= 0.02) return;                // 완전 축소 시 skip
  const pulse = 0.85 + 0.15 * Math.sin(elapsedMs / 180);
  const r = CORE.R * pulse * scale;

  ctx.fillStyle = cfg.bg;
  ctx.strokeStyle = cfg.coreColor;
  ctx.lineWidth = CORE.OUTLINE;
  ctx.shadowColor = cfg.wallGlow;
  ctx.shadowBlur = 12;

  ctx.beginPath();
  if (Number.isFinite(n)) {
    const verts = polygonVertices(n, 0, r, CANVAS.CX, CANVAS.CY);
    ctx.moveTo(verts[0].x, verts[0].y);
    for (let i = 1; i < verts.length; i++) ctx.lineTo(verts[i].x, verts[i].y);
    ctx.closePath();
  } else {
    ctx.arc(CANVAS.CX, CANVAS.CY, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
}

// ── 중앙 마스코트 (차원 이동 주체) ──────────────────
// 에셋 `/assets/mascot.png` 있으면 사용, 없으면 우주비행사 헬멧+오리너구리 부리 stub 을 그림.
// coreScale 따라 morph, elapsedMs 로 미세 bob 애니메이션.
function drawMascot(ctx, cfg, sprite, elapsedMs, coreScale = 1, cameraRot = 0) {
  if (coreScale <= 0.05) return;
  const cx = CANVAS.CX;
  const cy = CANVAS.CY;
  const breath = 0.96 + 0.04 * Math.sin(elapsedMs / 420);
  const s = coreScale * breath;
  const bob = Math.sin(elapsedMs / 600) * 1.4;

  if (sprite?.complete && sprite.naturalWidth > 0) {
    const size = 72 * s;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-cameraRot);                   // 카메라 회전 상쇄 — 항상 upright
    ctx.translate(0, bob);
    ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
    ctx.restore();
    return;
  }

  // Procedural 플레이스홀더 — 헬멧 + 부리 + 눈
  const R = 26 * s;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-cameraRot);                     // 카메라 회전 상쇄
  ctx.translate(0, bob);

  // 헬멧 바디
  ctx.fillStyle = '#0c1a26';
  ctx.strokeStyle = cfg.key;
  ctx.lineWidth = 1.8;
  ctx.shadowColor = cfg.wallGlow;
  ctx.shadowBlur = 9;
  ctx.beginPath();
  ctx.ellipse(0, 0, R, R * 1.05, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  // 바이저 (윗쪽 반사광)
  const visor = ctx.createLinearGradient(0, -R, 0, R * 0.2);
  visor.addColorStop(0, cfg.key);
  visor.addColorStop(1, 'rgba(30,50,70,0.4)');
  ctx.fillStyle = visor;
  ctx.globalAlpha = 0.4;
  ctx.beginPath();
  ctx.ellipse(0, -R * 0.12, R * 0.8, R * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // 눈 2개 (바이저 너머)
  ctx.fillStyle = cfg.key;
  ctx.beginPath();
  ctx.arc(-R * 0.28, -R * 0.06, R * 0.11, 0, Math.PI * 2);
  ctx.arc( R * 0.28, -R * 0.06, R * 0.11, 0, Math.PI * 2);
  ctx.fill();

  // 오리너구리 부리 (가로 타원) — 헬멧 하단
  ctx.fillStyle = '#c04820';
  ctx.strokeStyle = '#702810';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(0, R * 0.44, R * 0.56, R * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 콧구멍 힌트
  ctx.fillStyle = '#1a0808';
  ctx.beginPath();
  ctx.arc(-R * 0.18, R * 0.44, R * 0.045, 0, Math.PI * 2);
  ctx.arc( R * 0.18, R * 0.44, R * 0.045, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// ── 플레이어 잔상 ──────────────────────────────────
// C2: tier 있으면 tier.trailRgb 우선 사용 (콤보 등급업 시 색 변경)
function drawPlayerTrail(ctx, player, cfg, tier) {
  if (!player.trail || player.trail.length === 0) return;
  const rgb = tier?.trailRgb ?? cfg.trailRgb ?? '180,200,220';
  const maxAge = PLAYER.TRAIL_LEN * 0.03;
  const ANG_MIN = 0.03;            // 현재 각도와 3° 이내면 스킵 (halo 방지)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of player.trail) {
    const t = Math.max(0, 1 - s.age / maxAge);
    if (t <= 0.05) continue;
    const diff = Math.abs(normAngle(s.angle - player.angle));
    if (diff < ANG_MIN) continue;
    const { x, y } = polarToCart(s.angle, PLAYER.R, CANVAS.CX, CANVAS.CY);
    const r = PLAYER.SIZE * (0.35 + 0.25 * t);
    const alpha = 0.18 * t * t;
    ctx.fillStyle = `rgba(${rgb},${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ── 플레이어 ──────────────────────────────────────
function drawPlayer(ctx, player, phase, sprites, tier, elapsedMs) {
  const { x, y } = polarToCart(player.angle, PLAYER.R, CANVAS.CX, CANVAS.CY);
  const sprite = sprites[CURSOR_KEY[phase]];
  const cfg = PHASE[phase] ?? PHASE.JAZZ;

  // 피드백 #2: 커서 뒤 "배경 거슬림" 근본 해결 — 어두운 backdrop disc
  // 벽/배경이 커서 뒤에 겹칠 때 가독성 확보. radial gradient 로 edge 는 자연스럽게 fade
  const backdropR = PLAYER.SIZE * 2.6;
  const grad = ctx.createRadialGradient(x, y, 0, x, y, backdropR);
  grad.addColorStop(0,   'rgba(2,4,8,0.85)');
  grad.addColorStop(0.6, 'rgba(2,4,8,0.55)');
  grad.addColorStop(1,   'rgba(2,4,8,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, backdropR, 0, Math.PI * 2);
  ctx.fill();

  // C2: 콤보 tier ring — backdrop 위, 커서 아래
  if (tier?.ringColor) {
    const pulse = 0.8 + 0.2 * Math.sin((elapsedMs ?? 0) / 120);
    ctx.save();
    ctx.globalAlpha = tier.ringAlpha * pulse;
    ctx.strokeStyle = tier.ringColor;
    ctx.lineWidth = 2;
    ctx.shadowColor = tier.ringColor;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(x, y, PLAYER.SIZE * 2.1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(player.angle + Math.PI / 2);   // 삼각형이 중심을 향하도록

  // 무적 중: 고속 밝기/채도 flash — 색 파동으로 피격 인지 강화
  if (player.isInvincible) {
    const t = player.invincibleTimer;
    const pulse = 0.5 + 0.5 * Math.sin(t * 32);    // ~5Hz
    ctx.filter = `brightness(${1 + 1.2 * pulse}) saturate(${0.3 + 0.7 * pulse})`;
  }

  if (sprite?.complete && sprite.naturalWidth > 0) {
    // 피드백 #3: 커서 가독성 — 크기 약간↓ + 드롭섀도우로 밝은 벽 위에서도 실루엣 명확
    const s = PLAYER.SIZE * 3.2;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;
    ctx.drawImage(sprite, -s / 2, -s / 2, s, s);
    ctx.restore();
  } else {
    // 폴백 — 삼각형 커서 (무적 시엔 색 교체로 flash)
    const fill = player.isInvincible
      ? (Math.sin(player.invincibleTimer * 32) > 0 ? '#ffffff' : cfg.key)
      : cfg.key;
    ctx.fillStyle = fill;
    ctx.shadowColor = cfg.wallGlow;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, -PLAYER.SIZE);            // 뾰족이 바깥(화면 바깥쪽)을 향함
    ctx.lineTo(PLAYER.SIZE * 0.85, PLAYER.SIZE * 0.7);
    ctx.lineTo(-PLAYER.SIZE * 0.85, PLAYER.SIZE * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  ctx.filter = 'none';
  ctx.restore();
}

// ── 게이트/페이즈 전환 플래시 ───────────────────────
function drawGateFlash(ctx, gateEffect, cfg) {
  ctx.fillStyle = `rgba(${hexToRgb(cfg.key)},${gateEffect.alpha * 0.32})`;
  ctx.fillRect(0, 0, CANVAS.W, CANVAS.H);
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h, 16);
  return `${(n >> 16) & 0xff},${(n >> 8) & 0xff},${n & 0xff}`;
}

// ── 비네트 ─────────────────────────────────────────
function drawVignette(ctx, cfg) {
  const grad = ctx.createRadialGradient(
    CANVAS.CX, CANVAS.CY, CANVAS.H * 0.25,
    CANVAS.CX, CANVAS.CY, CANVAS.W * 0.75,
  );
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, cfg.vignetteEdge);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS.W, CANVAS.H);
}

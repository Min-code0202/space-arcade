import { CANVAS, ASSET, PHASE as P } from './constants.js';

// ── 플레이어 상태 → 스프라이트 키 매핑 ─────────────────
const PLAYER_SPRITE = {
  run:    'playerRun',
  jump:   'playerJump',
  fall:   'playerFall',
  land:   'playerLand',
  flight: 'playerFlight',
};

// ── 페이즈 → 배경 스프라이트 키 매핑 ────────────────────
const BG_KEYS = {
  NORMAL:  { far: 'bgNormalFar',  near: 'bgNormalNear'  },
  FLIGHT:  { far: 'bgFlightFar',  near: 'bgFlightNear'  },
  FLIP:    { far: 'bgFlipFar',    near: 'bgFlipNear'    },
  EXTREME: { far: 'bgExtremeFar', near: 'bgExtremeNear' },
};

// ── 페이즈 → 게이트 전환 스프라이트 ─────────────────────
const GATE_SPRITE = {
  NORMAL:  'gateNormal',
  FLIGHT:  'gateFlight',
  FLIP:    'gateFlip',
  EXTREME: 'gateExtreme',
  FINISH:  'gateFinish',
};

// ── 플로어/천장 타일 캐시 ─────────────────────────────
// 스프라이트 기반 — sprites.floorTile / ceilingTile 가 CANVAS 기준 세로 크기로 scale-to-fit
// 단, CSS pattern 은 원본 해상도 기준이라 createPattern 전 사이즈 조정 필요
const _patternCache = new Map();

function getTilePattern(ctx, sprite, cacheKey, targetH) {
  const key = `${cacheKey}:${targetH}`;
  if (_patternCache.has(key)) return _patternCache.get(key);
  if (!(sprite?.complete && sprite.naturalWidth > 0)) return null;

  const scale = targetH / sprite.naturalHeight;
  const w     = Math.round(sprite.naturalWidth * scale);
  const h     = Math.round(sprite.naturalHeight * scale);
  const c     = document.createElement('canvas');
  c.width = w; c.height = h;
  const tc = c.getContext('2d');
  tc.imageSmoothingEnabled = false;
  tc.drawImage(sprite, 0, 0, w, h);
  const pat = ctx.createPattern(c, 'repeat-x');
  _patternCache.set(key, pat);
  return pat;
}

// ── 메인 렌더 ─────────────────────────────────────────
export function render(ctx, state, sprites = {}) {
  const { player, visibleObjects, scrollX, bgTint,
          gateEffect, shake, particles, trail, phase } = state;
  const cfg = P[phase] ?? P.NORMAL;

  ctx.clearRect(0, 0, CANVAS.W, CANVAS.H);
  drawBackground(ctx, bgTint, scrollX, phase, cfg, sprites);

  const sx = shake?.x ?? 0, sy = shake?.y ?? 0;
  const shaking = sx !== 0 || sy !== 0;
  if (shaking) { ctx.save(); ctx.translate(sx, sy); }

  drawFloor(ctx, cfg, sprites, scrollX);
  drawObjects(ctx, visibleObjects, sprites, state.elapsedMs);
  if (trail)          drawTrail(ctx, trail, cfg);
  if (player.visible) drawPlayer(ctx, player, sprites);

  if (shaking) ctx.restore();

  if (particles)  particles.draw(ctx, sprites);
  if (gateEffect) drawGateFlash(ctx, gateEffect);
  drawVignette(ctx, cfg, phase, state.elapsedMs);
}

// ── 배경 ─────────────────────────────────────────────

function drawLayer(ctx, img, scrollX, factor) {
  if (!(img?.complete && img.naturalWidth > 0)) return false;
  const scale   = CANVAS.H / img.naturalHeight;
  const scaledW = img.naturalWidth * scale;
  const offset  = ((scrollX * factor) % scaledW + scaledW) % scaledW;
  ctx.drawImage(img, -offset, 0, scaledW, CANVAS.H);
  if (scaledW - offset < CANVAS.W) {
    ctx.drawImage(img, scaledW - offset, 0, scaledW, CANVAS.H);
  }
  return true;
}

function drawBackground(ctx, bgTint, scrollX, phase, cfg, sprites) {
  const keys = BG_KEYS[phase] ?? BG_KEYS.NORMAL;
  const far  = sprites[keys.far];
  const near = sprites[keys.near];

  const farDrawn = drawLayer(ctx, far, scrollX, 0.12);         // 느린 parallax
  if (!farDrawn) {
    // 폴백 그라디언트
    ctx.fillStyle = cfg.bg;
    ctx.fillRect(0, 0, CANVAS.W, CANVAS.H);
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS.H);
    grad.addColorStop(0, cfg.aura);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS.W, CANVAS.H);
  }
  drawLayer(ctx, near, scrollX, 0.45);                          // 빠른 parallax

  if (bgTint) {
    ctx.fillStyle = bgTint;
    ctx.fillRect(0, 0, CANVAS.W, CANVAS.H);
  }
}

// ── 바닥 ─────────────────────────────────────────────

function drawFloor(ctx, cfg, sprites, scrollX) {
  // 바닥 위 글로우 (페이즈 컬러 → 지면 안착감)
  const glow = ctx.createLinearGradient(0, CANVAS.FLOOR_Y - 24, 0, CANVAS.FLOOR_Y);
  glow.addColorStop(0, 'rgba(0,0,0,0)');
  glow.addColorStop(1, cfg.floorGlow);
  ctx.fillStyle = glow;
  ctx.fillRect(0, CANVAS.FLOOR_Y - 24, CANVAS.W, 24);

  // 바닥 타일 — 스프라이트 패턴으로 가로 타일링, 스크롤에 따라 translate
  const floorH  = CANVAS.H - CANVAS.FLOOR_Y;            // 60
  const floorSp = sprites.floorTile;
  const floorPat = getTilePattern(ctx, floorSp, 'floor', floorH);
  if (floorPat) {
    ctx.save();
    ctx.translate(-(scrollX % (floorSp.naturalWidth * (floorH / floorSp.naturalHeight))), CANVAS.FLOOR_Y);
    ctx.fillStyle = floorPat;
    ctx.fillRect(0, 0, CANVAS.W + 400, floorH);
    ctx.restore();
  } else {
    // 폴백 — 단색 어둠 갈색
    ctx.fillStyle = '#1a120a';
    ctx.fillRect(0, CANVAS.FLOOR_Y, CANVAS.W, floorH);
  }

  // 천장 타일 — FLIP 모드에서 판넬감, 평소에도 배경 마감
  const ceilH   = CANVAS.CEIL_Y;                         // 60
  const ceilSp  = sprites.ceilingTile;
  const ceilPat = getTilePattern(ctx, ceilSp, 'ceiling', ceilH);
  if (ceilPat) {
    ctx.save();
    ctx.translate(-(scrollX % (ceilSp.naturalWidth * (ceilH / ceilSp.naturalHeight))), 0);
    ctx.fillStyle = ceilPat;
    ctx.fillRect(0, 0, CANVAS.W + 400, ceilH);
    ctx.restore();

    // 천장 아래 글로우 — 페이즈 컬러 (대칭감)
    const ceilGlow = ctx.createLinearGradient(0, CANVAS.CEIL_Y, 0, CANVAS.CEIL_Y + 24);
    ceilGlow.addColorStop(0, cfg.floorGlow);
    ceilGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ceilGlow;
    ctx.fillRect(0, CANVAS.CEIL_Y, CANVAS.W, 24);
  } else {
    // 폴백 — 얇은 구분선
    ctx.fillStyle = 'rgba(120,90,50,0.3)';
    ctx.fillRect(0, CANVAS.CEIL_Y, CANVAS.W, 1);
  }
}

// ── 트레일 ────────────────────────────────────────────

function drawTrail(ctx, trail, cfg) {
  // 원형 글로우 — 스프라이트 뒤에 사각형이 보이지 않도록 부드러운 원으로
  for (let i = 0; i < trail.length; i++) {
    const alpha = ((i + 1) / trail.length) * 0.14;
    const scale = 0.22 + (i / trail.length) * 0.28;
    const t  = trail[i];
    const cx = t.x + ASSET.PLAYER.W / 2;
    const cy = t.y + ASSET.PLAYER.H / 2;
    const r  = (ASSET.PLAYER.W / 2) * scale;
    ctx.globalAlpha = alpha;
    ctx.fillStyle   = `rgb(${cfg.trailRgb})`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ── 플레이어 ──────────────────────────────────────────

function drawPlayer(ctx, player, sprites) {
  const isInv   = player.isInvincible;
  const blinkOn = !isInv || Math.floor(player.blinkTimer / 0.1) % 2 === 0;
  if (!blinkOn) return;

  const spriteKey = PLAYER_SPRITE[player.state] ?? 'playerRun';
  const sprite    = sprites[spriteKey];
  const isFlip    = player.mode === 'FLIP';

  ctx.save();
  if (isInv) ctx.globalAlpha = 0.75 + Math.sin(player.blinkTimer * 25) * 0.25;

  if (sprite?.complete && sprite.naturalWidth > 0) {
    if (isFlip) {
      ctx.translate(player.x + ASSET.PLAYER.W / 2, player.y + ASSET.PLAYER.H / 2);
      ctx.scale(1, -1);
      ctx.drawImage(sprite, -ASSET.PLAYER.W / 2, -ASSET.PLAYER.H / 2, ASSET.PLAYER.W, ASSET.PLAYER.H);
    } else {
      ctx.drawImage(sprite, player.x, player.y, ASSET.PLAYER.W, ASSET.PLAYER.H);
    }
  } else {
    // 판타지 폴백 — 횃불색 입방체
    ctx.fillStyle = '#2e1e08';
    ctx.fillRect(player.x, player.y, ASSET.PLAYER.W, ASSET.PLAYER.H);
    ctx.fillStyle = isInv ? 'rgba(255,220,80,0.55)' : 'rgba(200,130,40,0.30)';
    ctx.fillRect(player.x + 4, player.y + 4, ASSET.PLAYER.W - 8, ASSET.PLAYER.H - 8);
  }

  ctx.restore();
  ctx.globalAlpha = 1;
}

// ── 오브젝트 ──────────────────────────────────────────

function drawObjects(ctx, objects, sprites, elapsedMs) {
  for (const obj of objects) {
    if (obj.collected) continue;
    if (obj.consumed) continue;
    switch (obj.type) {
      case 'spike':
      case 'spike_ceil':       drawSpike(ctx, obj, sprites);     break;
      case 'block':            drawBlock(ctx, obj, sprites);     break;
      case 'pipe_top':         drawPipeSegment(ctx, obj, sprites, 'top');    break;
      case 'pipe_bottom':      drawPipeSegment(ctx, obj, sprites, 'bottom'); break;
      case 'coin':             drawCoin(ctx, obj, sprites);      break;
      case 'gate':             drawGate(ctx, obj, sprites);      break;
      case 'finish':           drawFinish(ctx, obj, sprites);    break;
      case 'fireball':         drawFireball(ctx, obj, elapsedMs, sprites); break;
      case 'lava_pit':         drawLavaPit(ctx, obj, elapsedMs, sprites);  break;
      case 'swinging_axe':     drawSwingingAxe(ctx, obj, sprites);         break;
      case 'ghost_pillar':     drawGhostPillar(ctx, obj, sprites);           break;
      case 'moving_platform':  drawMovingPlatform(ctx, obj, sprites); break;
      case 'orb':              drawOrb(ctx, obj, elapsedMs, sprites);        break;
      case 'astral_orb':       drawAstralOrb(ctx, obj, elapsedMs, sprites);  break;
    }
  }
}

function drawSpike(ctx, obj, sprites) {
  const sprite  = sprites.spike;
  const isCeil  = obj.type === 'spike_ceil';

  if (sprite?.complete && sprite.naturalWidth > 0) {
    ctx.save();
    // 피드백 #5: 배경 대비 실루엣 강화 — 드롭섀도우
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = isCeil ? -2 : 2;
    if (isCeil) {
      ctx.translate(obj.screenX + obj.w / 2, obj.y + obj.h / 2);
      ctx.scale(1, -1);
      ctx.drawImage(sprite, -obj.w / 2, -obj.h / 2, obj.w, obj.h);
    } else {
      ctx.drawImage(sprite, obj.screenX, obj.y, obj.w, obj.h);
    }
    ctx.restore();
    return;
  }

  // 폴백 — 판타지 돌가시
  const x = obj.screenX, y = obj.y, w = obj.w, h = obj.h;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  if (isCeil) {
    ctx.moveTo(x + w / 2 + 2, y + h + 2);
    ctx.lineTo(x + w + 2, y + 2);
    ctx.lineTo(x + 2,     y + 2);
  } else {
    ctx.moveTo(x + w / 2 + 2, y + 2);
    ctx.lineTo(x + w + 2, y + h + 2);
    ctx.lineTo(x + 2,     y + h + 2);
  }
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#d4bc80';
  ctx.beginPath();
  if (isCeil) {
    ctx.moveTo(x + w / 2, y + h);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x,     y);
  } else {
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x,     y + h);
  }
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffe8b0';
  ctx.beginPath();
  if (isCeil) {
    ctx.moveTo(x + w / 2, y + h);
    ctx.lineTo(x + w / 2 + 4, y + 3);
    ctx.lineTo(x + w / 2,     y + 6);
  } else {
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2 + 4, y + h - 3);
    ctx.lineTo(x + w / 2,     y + h - 6);
  }
  ctx.closePath();
  ctx.fill();
}

// paddle 스프라이트를 정수배로 tiling — 자르거나 stretch 하지 말 것.
// obj.w, obj.h 는 항상 ASSET.BLOCK.W/H 의 정수배로 전달됨.
function drawBlock(ctx, obj, sprites) {
  const sprite = sprites.block;
  const UW = ASSET.BLOCK.W, UH = ASSET.BLOCK.H;   // 56, 44
  if (sprite?.complete && sprite.naturalWidth > 0) {
    // 피드백 #5: 블록 윤곽 강화 — 전체 블록 그룹에 통합 드롭섀도우 한번만
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    for (let yy = obj.y; yy < obj.y + obj.h; yy += UH) {
      for (let xx = obj.screenX; xx < obj.screenX + obj.w; xx += UW) {
        ctx.drawImage(sprite, xx, yy, UW, UH);
      }
    }
    ctx.restore();
    // 상단 하이라이트 라인 — 착지 가능 표시
    ctx.fillStyle = 'rgba(255,220,140,0.55)';
    ctx.fillRect(obj.screenX, obj.y, obj.w, 2);
    return;
  }
  // 판타지 폴백 — paddle 타일 반복
  for (let yy = obj.y; yy < obj.y + obj.h; yy += UH) {
    for (let xx = obj.screenX; xx < obj.screenX + obj.w; xx += UW) {
      ctx.fillStyle = '#4a3824'; ctx.fillRect(xx, yy, UW, UH);
      ctx.fillStyle = '#6e5438'; ctx.fillRect(xx, yy, UW, 3);
      ctx.fillStyle = '#5a4630'; ctx.fillRect(xx, yy, 3, UH);
      ctx.fillStyle = '#1e0e06'; ctx.fillRect(xx + UW - 3, yy, 3, UH);
      ctx.fillStyle = '#180a04'; ctx.fillRect(xx, yy + UH - 3, UW, 3);
    }
  }
}

// ── PIPE: 스프라이트 자체에 양끝 석조 cap이 대칭 내장됨 → 그대로 stretch ─────
// eslint-disable-next-line no-unused-vars
function drawPipeSegment(ctx, obj, sprites, end) {
  const sprite = sprites.pipe;
  const x = obj.screenX, y = obj.y, w = obj.w, h = obj.h;

  if (sprite?.complete && sprite.naturalWidth > 0) {
    ctx.drawImage(sprite, x, y, w, h);
    return;
  }

  // 폴백 — 단순 기둥
  ctx.fillStyle = '#1a1628'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#302858'; ctx.fillRect(x, y, 4, h);
  ctx.fillStyle = '#0c0a18'; ctx.fillRect(x + w - 4, y, 4, h);
}

function drawCoin(ctx, obj, sprites) {
  const sprite = sprites.coin;
  // 피드백 #5: coin 은 "수집" — 부드러운 노란 글로우로 fireball 과 혼동 방지
  const cx = obj.screenX + obj.w / 2;
  const cy = obj.y + obj.h / 2;
  const r  = obj.w / 2;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [rr, a] of [[r * 1.8, 0.10], [r * 1.3, 0.18]]) {
    ctx.fillStyle = `rgba(255,220,100,${a})`;
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  if (sprite?.complete && sprite.naturalWidth > 0) {
    ctx.drawImage(sprite, obj.screenX, obj.y, obj.w, obj.h);
    return;
  }
  ctx.fillStyle = '#e8a020';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
}

const GATE_LABEL = {
  NORMAL:  'ARCANE',
  FLIGHT:  'ASTRAL',
  FLIP:    'REVERSAL',
  EXTREME: 'INFERNO',
};

// 게이트 drawing 스펙 — play area 내부에 적정 크기의 도어로 렌더
const GATE_MAX_W = 240;   // 피드책 #4: 180 → 240 — 게이트 존재감 ↑

function drawGateSprite(ctx, sp, obj, alpha = 0.88) {
  const bot = obj.y + obj.h;
  const maxH = obj.h;
  const scale = Math.min(maxH / sp.naturalHeight, GATE_MAX_W / sp.naturalWidth);
  const drawW = sp.naturalWidth * scale;
  const drawH = sp.naturalHeight * scale;
  const drawY = bot - drawH;                 // 바닥 정렬
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(sp, obj.screenX - drawW / 2, drawY, drawW, drawH);
  ctx.restore();
}

function drawGate(ctx, obj, sprites) {
  const cfg   = P[obj.nextPhase] ?? P.NORMAL;
  const color = cfg.gateColor;
  const x     = obj.screenX;
  const top   = obj.y;
  const bot   = obj.y + obj.h;

  const spKey = GATE_SPRITE[obj.nextPhase];
  const sp    = spKey && sprites[spKey];
  if (sp?.complete && sp.naturalWidth > 0) {
    drawGateSprite(ctx, sp, obj);
  } else {
    // 폴백 — 점선 세로 라인
    ctx.strokeStyle = color + '44';
    ctx.lineWidth   = 7;
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bot); ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash([10, 5]);
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bot); ctx.stroke();
    ctx.setLineDash([]);
  }

  // 페이즈 레이블 — 게이트 상단 위
  const label = GATE_LABEL[obj.nextPhase] ?? obj.nextPhase;
  ctx.font          = "bold 12px 'DotGothic16', monospace";
  ctx.fillStyle     = color;
  ctx.globalAlpha   = 0.95;
  ctx.textAlign     = 'center';
  ctx.textBaseline  = 'bottom';
  ctx.fillText(label, x, top - 4);
  ctx.globalAlpha   = 1;
  ctx.textAlign     = 'left';
  ctx.textBaseline  = 'alphabetic';
}

function drawFinish(ctx, obj, sprites) {
  const x = obj.screenX;
  const top = obj.y;

  const sp = sprites.gateFinish;
  if (sp?.complete && sp.naturalWidth > 0) {
    drawGateSprite(ctx, sp, obj, 0.92);
  } else {
    ctx.strokeStyle = '#ffe080';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 4]);
    ctx.beginPath();
    ctx.moveTo(x, top); ctx.lineTo(x, obj.y + obj.h);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.font          = "bold 13px 'DotGothic16', monospace";
  ctx.fillStyle     = '#ffe080';
  ctx.globalAlpha   = 0.95;
  ctx.textAlign     = 'center';
  ctx.textBaseline  = 'bottom';
  ctx.fillText('GOAL', x, top - 4);
  ctx.globalAlpha   = 1;
  ctx.textAlign     = 'left';
  ctx.textBaseline  = 'alphabetic';
}

function drawGateFlash(ctx, gateEffect) {
  // 페이즈 진입 순간의 컬러 플래시만 — gate 스프라이트는 in-world 에서 렌더됨
  // FINISH는 노란색으로 별도 처리
  const rgb = gateEffect.phase === 'FINISH'
    ? '255,220,120'
    : (P[gateEffect.phase] ?? P.NORMAL).gateFlashRgb;
  ctx.fillStyle = `rgba(${rgb},${gateEffect.alpha * 0.28})`;
  ctx.fillRect(0, 0, CANVAS.W, CANVAS.H);
}

// ── 신규 장애물 ──────────────────────────────────────

function drawFireball(ctx, obj, elapsedMs, sprites) {
  const t  = elapsedMs / 1000;
  const cx = obj.screenX + obj.w / 2;
  const cy = obj.y + obj.h / 2;
  const r  = obj.w / 2;
  const pulse = 0.85 + 0.15 * Math.sin(t * 12);

  // 피드백 #5: "coin 인지 장애물인지" 혼란 방지 — 붉은 위험 글로우 강조 + 경고 링
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [rr, a] of [[r * 2.6, 0.10], [r * 2.0, 0.20], [r * 1.4, 0.32]]) {
    ctx.fillStyle = `rgba(255,40,10,${a * pulse})`;
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // 경고 점선 링 — "이거 만지면 위험" 명확화
  ctx.save();
  ctx.strokeStyle = `rgba(255,60,30,${0.75 * pulse})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.lineDashOffset = -t * 18;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.55, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  const sp = sprites.fireball;
  if (sp?.complete && sp.naturalWidth > 0) {
    const s = obj.w * pulse;
    ctx.drawImage(sp, cx - s / 2, cy - s / 2, s, s);
    return;
  }

  // 폴백 — 붉은 톤 강조
  ctx.fillStyle = '#ff4018';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.95 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffb040';
  ctx.beginPath(); ctx.arc(cx - r * 0.15, cy - r * 0.15, r * 0.55 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffd0';
  ctx.beginPath(); ctx.arc(cx - r * 0.25, cy - r * 0.25, r * 0.22, 0, Math.PI * 2); ctx.fill();
}

function drawLavaPit(ctx, obj, elapsedMs, sprites) {
  const t = elapsedMs / 1000;
  const x = obj.screenX, y = obj.y, w = obj.w;
  const bottomH = CANVAS.H - y;

  const sp = sprites.lavaPit;
  if (sp?.complete && sp.naturalWidth > 0) {
    // 스프라이트 가로 타일링 (aspect 비율 유지)
    const tileW  = Math.max(48, Math.round(sp.naturalWidth * (bottomH / sp.naturalHeight)));
    const offset = (t * 60) % tileW;
    for (let xx = x - offset; xx < x + w; xx += tileW) {
      const drawX = Math.max(xx, x);
      const drawW = Math.min(xx + tileW, x + w) - drawX;
      if (drawW <= 0) continue;
      const srcX  = ((drawX - xx) / tileW) * sp.naturalWidth;
      const srcW  = (drawW / tileW) * sp.naturalWidth;
      ctx.drawImage(sp, srcX, 0, srcW, sp.naturalHeight, drawX, y, drawW, bottomH);
    }
    // 위험 표시 — 상단 경고 라인 (가독성)
    ctx.fillStyle = 'rgba(255,60,20,0.55)';
    ctx.fillRect(x, y - 3, w, 3);
    ctx.fillStyle = '#ffd070';
    ctx.fillRect(x, y - 1, w, 1);
    return;
  }

  // 폴백 — 그라디언트
  const grad = ctx.createLinearGradient(0, y, 0, y + bottomH);
  grad.addColorStop(0,   '#ff9020');
  grad.addColorStop(0.3, '#e05010');
  grad.addColorStop(1,   '#501008');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, bottomH);
  for (let i = 0; i < 4; i++) {
    const offset = (t * 40 + i * 33) % w;
    ctx.fillStyle = 'rgba(255,220,120,0.5)';
    ctx.fillRect(x + offset, y + 2 + Math.sin(t * 6 + i) * 3, 12, 3);
  }
  ctx.fillStyle = 'rgba(255,60,20,0.6)'; ctx.fillRect(x, y - 3, w, 3);
  ctx.fillStyle = '#ffd070';             ctx.fillRect(x, y - 1, w, 1);
}

function drawSwingingAxe(ctx, obj, sprites) {
  const x0   = obj.screenX + obj.w / 2;
  const yTop = CANVAS.CEIL_Y + 2;
  const xNow = x0 + (obj.xOffset ?? 0);
  const yNow = obj.y + obj.h / 2;

  // 체인 (앵커→도끼날)
  ctx.strokeStyle = '#5a5a66';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x0, yTop); ctx.lineTo(xNow, yNow); ctx.stroke();
  ctx.strokeStyle = '#8a8a96';
  ctx.lineWidth = 1;
  ctx.stroke();

  // 천장 앵커
  ctx.fillStyle = '#4a3824';
  ctx.fillRect(x0 - 6, yTop - 4, 12, 6);

  // 도끼날 — 스프라이트 우선
  const sp = sprites.axeBlade;
  if (sp?.complete && sp.naturalWidth > 0) {
    ctx.drawImage(sp, xNow - obj.w / 2, yNow - obj.h / 2, obj.w, obj.h);
    return;
  }

  // 폴백 (핸들 + 날)
  ctx.save();
  ctx.translate(xNow, yNow);
  ctx.fillStyle = '#3a2812';
  ctx.fillRect(-2, -obj.h / 2, 4, obj.h);
  ctx.fillStyle = '#c0c4cc';
  ctx.beginPath();
  ctx.moveTo(-obj.w / 2, obj.h / 2);
  ctx.lineTo( obj.w / 2, obj.h / 2 - 4);
  ctx.lineTo( obj.w / 2 - 4, obj.h / 2 + 4);
  ctx.lineTo(-obj.w / 2 + 4, obj.h / 2 + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8ecf0';
  ctx.beginPath();
  ctx.moveTo(-obj.w / 2 + 4, obj.h / 2);
  ctx.lineTo( obj.w / 2 - 6, obj.h / 2 - 2);
  ctx.lineTo(-obj.w / 2 + 8, obj.h / 2 + 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawGhostPillar(ctx, obj, sprites) {
  const alpha = obj.alpha ?? (obj.isActive ? 1 : 0);
  const x = obj.screenX, y = obj.y, w = obj.w, h = obj.h;

  if (alpha <= 0.01) {
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = '#9050d0';
    ctx.lineWidth   = 1;
    ctx.setLineDash([5, 5]);
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.setLineDash([]);
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.globalAlpha = alpha;

  // 외곽 글로우 (스프라이트 뒤에 깔아 유령 느낌 강화)
  ctx.fillStyle = `rgba(170,90,220,${0.28 * alpha})`;
  ctx.fillRect(x - 4, y, w + 8, h);

  const sp = sprites.ghostPillar;
  if (sp?.complete && sp.naturalWidth > 0) {
    ctx.drawImage(sp, x, y, w, h);
    ctx.restore();
    return;
  }

  // 폴백 — 어둠 보라 + 룬
  ctx.fillStyle = '#3a1850'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#502068'; ctx.fillRect(x + 2, y, 3, h);
  ctx.fillStyle = '#1c0a28'; ctx.fillRect(x + w - 4, y, 3, h);
  ctx.fillStyle = '#d090ff';
  for (let i = 0; i < 4; i++) {
    const ry = y + 20 + i * (h - 40) / 3;
    ctx.fillRect(x + w / 2 - 3, ry, 6, 2);
    ctx.fillRect(x + w / 2 - 1, ry - 2, 2, 6);
  }
  ctx.restore();
}

function drawMovingPlatform(ctx, obj, sprites) {
  const x = obj.screenX, y = obj.y, w = obj.w, h = obj.h;
  // 피드백 #7: 기본 블록과 시각 구분 — 시안 글로우 + 상하 화살표 마커 + 부유 티끌
  //             obj.y 는 baseY + yOffset 로 매 프레임 갱신됨 (실제 부유)

  // 바닥 그림자 (부유감)
  ctx.fillStyle = 'rgba(138,184,212,0.28)';
  ctx.beginPath();
  ctx.ellipse(x + w / 2, (obj.baseY ?? y) + h + 10, w / 2 + 6, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // 상단 에너지 글로우
  const grad = ctx.createLinearGradient(0, y - 6, 0, y + h);
  grad.addColorStop(0, 'rgba(120,220,255,0.60)');
  grad.addColorStop(1, 'rgba(40,120,180,0.15)');
  ctx.fillStyle = grad;
  ctx.fillRect(x - 2, y - 6, w + 4, h + 6);

  const sp = sprites.movingPlatform ?? sprites.block;
  if (sp?.complete && sp.naturalWidth > 0) {
    ctx.drawImage(sp, x, y, w, h);
  } else {
    ctx.fillStyle = '#2a4a68'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#60a0c8'; ctx.fillRect(x, y, w, 3);
  }

  // 상/하 화살표 마커 — 움직이는 방향성 명확화
  ctx.save();
  ctx.fillStyle = 'rgba(180,230,255,0.92)';
  const cx = x + w / 2;
  const arrowY = y - 10;
  // 위 삼각형
  ctx.beginPath();
  ctx.moveTo(cx, arrowY);
  ctx.lineTo(cx - 5, arrowY + 6);
  ctx.lineTo(cx + 5, arrowY + 6);
  ctx.closePath();
  ctx.fill();
  // 아래 삼각형
  ctx.beginPath();
  ctx.moveTo(cx, y + h + 14);
  ctx.lineTo(cx - 5, y + h + 8);
  ctx.lineTo(cx + 5, y + h + 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawOrb(ctx, obj, elapsedMs, sprites) {
  const t  = elapsedMs / 1000;
  const cx = obj.screenX + obj.w / 2;
  const cy = obj.y + obj.h / 2 + Math.sin(t * 3) * 3;   // 부유 애니
  const r  = obj.w / 2;
  const pulse = 0.8 + 0.2 * Math.sin(t * 6);

  // 외부 글로우 (노란)
  for (const [rr, a] of [[r * 2, 0.08], [r * 1.5, 0.16], [r * 1.15, 0.28]]) {
    ctx.fillStyle = `rgba(255,220,100,${a * pulse})`;
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.fill();
  }

  const sp = sprites.jumpOrb;
  if (sp?.complete && sp.naturalWidth > 0) {
    const s = obj.w * pulse;
    ctx.drawImage(sp, cx - s / 2, cy - s / 2, s, s);
    return;
  }

  // 폴백
  ctx.strokeStyle = '#ffe060';
  ctx.lineWidth   = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffffd0';
  const pts = 5;
  ctx.beginPath();
  for (let i = 0; i < pts * 2; i++) {
    const a = (i / (pts * 2)) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 === 0 ? r * 0.5 : r * 0.22;
    const px = cx + Math.cos(a + t * 0.8) * rr;
    const py = cy + Math.sin(a + t * 0.8) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

// astral_orb — FLIGHT 전용 마법 에너지 장벽 (Astral 테마)
// 피드백 v4 #1: coin 과 혼동 금지 — 강한 보라/마젠타 danger 글로우 + 붉은 점선 경고 링
function drawAstralOrb(ctx, obj, elapsedMs, sprites) {
  const t   = elapsedMs / 1000;
  const cx  = obj.screenX + obj.w / 2;
  const cy  = obj.y + obj.h / 2;
  const r   = obj.w / 2;
  const pulse = 0.82 + 0.18 * Math.sin(t * 7);

  // 외부 글로우 — 보라빛 danger (coin 노란색 대비)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [rr, a, col] of [
    [r * 2.6, 0.12, '200,60,200'],   // 마젠타 바깥
    [r * 1.8, 0.22, '160,80,255'],   // 보라 중간
    [r * 1.2, 0.35, '255,80,220'],   // 핫핑크 코어
  ]) {
    ctx.fillStyle = `rgba(${col},${a * pulse})`;
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // 붉은 점선 경고 링 — fireball 과 같은 "danger" 언어
  ctx.save();
  ctx.strokeStyle = `rgba(255,60,80,${0.85 * pulse})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.lineDashOffset = -t * 22;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.55, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 방사형 위험 가시 (4방향) — "만지지 마" 기호 보강
  ctx.save();
  ctx.strokeStyle = `rgba(255,100,120,${0.75 * pulse})`;
  ctx.lineWidth = 2.2;
  const spikeBase = r * 1.25;
  const spikeTip  = r * 1.75;
  for (let i = 0; i < 4; i++) {
    const a = (t * 0.8) + i * Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * spikeBase, cy + Math.sin(a) * spikeBase);
    ctx.lineTo(cx + Math.cos(a) * spikeTip,  cy + Math.sin(a) * spikeTip);
    ctx.stroke();
  }
  ctx.restore();

  const sp = sprites.astralOrb;
  if (sp?.complete && sp.naturalWidth > 0) {
    // 회전 + 맥동
    const rot = t * 1.4;
    const s   = obj.w * pulse;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.drawImage(sp, -s / 2, -s / 2, s, s);
    ctx.restore();
    return;
  }

  // 폴백 — 보라/마젠타 danger core
  ctx.fillStyle = '#a020c0';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.92 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff60d0';
  ctx.beginPath(); ctx.arc(cx - r * 0.18, cy - r * 0.18, r * 0.48 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd0e8';
  ctx.beginPath(); ctx.arc(cx - r * 0.28, cy - r * 0.28, r * 0.20, 0, Math.PI * 2); ctx.fill();
}

function drawVignette(ctx, cfg, phase, elapsedMs) {
  const grad = ctx.createRadialGradient(
    CANVAS.W / 2, CANVAS.H / 2, CANVAS.H * 0.25,
    CANVAS.W / 2, CANVAS.H / 2, CANVAS.W * 0.72,
  );
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, cfg.vignetteEdge);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS.W, CANVAS.H);

  // EXTREME 전용 — 1.5Hz 적색 펄스 (긴박함 강화)
  if (phase === 'EXTREME') {
    const t     = elapsedMs / 1000;
    const pulse = 0.10 * (0.5 + 0.5 * Math.sin(t * Math.PI * 3.0));
    ctx.fillStyle = `rgba(160,8,0,${pulse.toFixed(3)})`;
    ctx.fillRect(0, 0, CANVAS.W, CANVAS.H);
  }
}

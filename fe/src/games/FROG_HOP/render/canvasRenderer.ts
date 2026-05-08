// ─────────────────────────────────────────────────────────────────────────────
// FROG_HOP 한 프레임 렌더링 (수영 모델).
//
// 시점:  탑다운. row+1 = 화면 위, col+1 = 화면 오른쪽.
// 카메라: col/row 모두 캐릭터 추적. 양옆도 무한 확장 느낌.
// 그리기 순서: 배경 → 발판(lotus 5초 fade) → 악어 → 캐릭터(수영 중엔 얼굴만) → 사망.
// ─────────────────────────────────────────────────────────────────────────────

import {
  CAMERA_CX,
  CAMERA_CY,
  COLS,
  DESIGN_H,
  DESIGN_W,
  LOTUS_LAND_DURATION_MS,
  SMALL_LOTUS_SCALE,
  TILE_W,
  VISIBLE_ROWS,
} from "../core/constants";
import { worldOf } from "../core/coords";
import { tileCurrentCol } from "../core/mapGenerator";
import type { GameState, Tile } from "../core/types";
import type { AssetLoader } from "./AssetLoader";
import type { FrogHopAssetKey } from "./assetRegistry";

const FROG_SHEET_COLS = 3;
const FROG_SHEET_ROWS = 3;

// 수영 sprite 사이클 — 한 사이클(9프레임) 720ms로 반복.
const SWIM_CYCLE_MS = 720;
// 입력 burst — keypress가 짧아도 이 시간 동안은 sprite 시퀀스 강제 재생 (점프 모션 인지).
const INPUT_BURST_MS = 280;
// 착지 splash 효과 지속 시간.
const SPLASH_MS = 500;

interface RenderOpts {
  ctx: CanvasRenderingContext2D;
  state: GameState;
  loader: AssetLoader<FrogHopAssetKey>;
  perfNow: number;
}

export function renderFrame({ ctx, state, loader, perfNow }: RenderOpts): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 사망 흔들림
  let shakeX = 0;
  let shakeY = 0;
  if (state.shakeUntil > perfNow) {
    const remaining = state.shakeUntil - perfNow;
    const intensity = Math.min(1, remaining / 400) * 6;
    shakeX = (Math.random() - 0.5) * 2 * intensity;
    shakeY = (Math.random() - 0.5) * 2 * intensity;
  }
  ctx.translate(shakeX, shakeY);

  // 카메라 — col은 lerp(cameraCol), row는 자동 스크롤하는 cameraRow 사용.
  // 캐릭터가 카메라 뒤로 떨어지면 화면 밖이라 죽음 판정.
  const camCol = state.cameraCol;
  const camRow = state.cameraRow;

  drawBackground(ctx, camCol, camRow, loader);

  // 발판/악어 표시 범위 — col은 카메라 ±6 col만 가시.
  const minRow = Math.max(0, Math.floor(camRow) - 6);
  const maxRow = Math.floor(camRow) + VISIBLE_ROWS;
  const colHalf = 6; // 화면 가시 col 반경

  for (let rIdx = maxRow; rIdx >= minRow; rIdx--) {
    const row = state.rows.get(rIdx);
    if (!row) continue;

    for (const tile of row.tiles) {
      // 가라앉은 lotus는 영영 안 그림 (영구 disable).
      if (
        tile.kind !== "stone" &&
        state.depletedLotuses.has(`${rIdx}:${tile.baseCol}`)
      ) {
        continue;
      }
      const col = tileCurrentCol(row, tile, perfNow);
      const dCol = wrapShortestCol(col, camCol);
      if (Math.abs(dCol) > colHalf) continue;
      const { sx, sy } = worldToScreen(camCol + dCol, rIdx, camCol, camRow);
      // lotus fade — fadingLotuses에 등록된 lotus는 시작 시각부터 시간 따라 alpha 감소.
      // 캐릭터가 그 lotus 위에 있든 없든 진행 (한 번 시작되면 계속).
      let alpha = 1;
      if (tile.kind !== "stone") {
        const fadeStart = state.fadingLotuses.get(`${rIdx}:${tile.baseCol}`);
        if (fadeStart != null) {
          const elapsed = perfNow - fadeStart;
          alpha = Math.max(0.1, 1 - elapsed / LOTUS_LAND_DURATION_MS);
        }
      }
      drawTile(ctx, loader, tile.kind, sx, sy, alpha);
    }

    for (const c of row.crocs) {
      const dCol = wrapShortestCol(c.col, camCol);
      if (Math.abs(dCol) > colHalf) continue;
      const { sx, sy } = worldToScreen(camCol + dCol, rIdx, camCol, camRow);
      drawCrocodile(ctx, loader, sx, sy, c.dir);
    }
  }

  // 캐릭터 — 점프 중이면 from/to 사이 보간된 col/row로 그림.
  if (!state.dead) {
    let drawCol = state.col;
    let drawRow = state.row;
    if (state.jump) {
      const t = Math.min(
        1,
        Math.max(0, (perfNow - state.jump.startMs) / state.jump.durationMs),
      );
      // wrap 점프(col 0↔COLS-1)는 보간 어색해서 wrap 차이가 크면 to col 즉시 사용.
      const colDiff = state.jump.toCol - state.jump.fromCol;
      if (Math.abs(colDiff) > COLS / 2) {
        drawCol = state.jump.toCol;
      } else {
        drawCol = state.jump.fromCol + colDiff * t;
      }
      drawRow = state.jump.fromRow + (state.jump.toRow - state.jump.fromRow) * t;
    }
    const { sx, sy } = worldToScreen(drawCol, drawRow, camCol, camRow);
    drawFrog(ctx, loader, sx, sy, state, perfNow);
  }

  // 착지 splash — 발판에 도착한 시점에 트리거된 찰박 효과.
  if (state.splashFx) {
    const elapsed = perfNow - state.splashFx.startMs;
    if (elapsed < SPLASH_MS) {
      const { sx, sy } = worldToScreen(
        state.splashFx.col,
        state.splashFx.row,
        camCol,
        camRow,
      );
      drawLandingSplash(ctx, sx, sy, elapsed);
    }
  }

  // 사망 풍덩
  if (state.deathFx) {
    const elapsed = perfNow - state.deathFx.startMs;
    if (elapsed < 600) {
      const { sx, sy } = worldToScreen(
        state.deathFx.col,
        state.deathFx.row,
        camCol,
        camRow,
      );
      drawSplash(ctx, sx, sy, elapsed);
    }
  }

  ctx.restore();
}

function worldToScreen(
  col: number,
  row: number,
  camCol: number,
  camRow: number,
): { sx: number; sy: number } {
  const cam = worldOf(camCol, camRow);
  const w = worldOf(col, row);
  return {
    sx: w.wx - cam.wx + CAMERA_CX,
    sy: w.wy - cam.wy + CAMERA_CY,
  };
}

// wrap 거리(부호 포함, |result| <= COLS/2). camCol과의 가시성 판정용.
function wrapShortestCol(c: number, ref: number): number {
  let d = c - ref;
  while (d > COLS / 2) d -= COLS;
  while (d < -COLS / 2) d += COLS;
  return d;
}

// ── 배경 ─────────────────────────────────────────────────────────────────
// 배경 이미지를 자연 크기 그대로 타일링. 카메라 이동에 따라 흐르지 않음(고정) —
// 그러면 wrap 시 끊김 자체가 안 보임. 캐릭터/발판/악어만 카메라 따라 흐름.
function drawBackground(
  ctx: CanvasRenderingContext2D,
  _camCol: number,
  _camRow: number,
  loader: AssetLoader<FrogHopAssetKey>,
): void {
  const img = loader.get("back");
  if (!img) {
    ctx.fillStyle = "#3aa9d6";
    ctx.fillRect(0, 0, DESIGN_W, DESIGN_H);
    return;
  }
  const bgW = img.naturalWidth || 414;
  const bgH = img.naturalHeight || 231;
  // (0,0) 정수 좌표부터 자연 크기로 반복 타일링.
  for (let y = 0; y < DESIGN_H; y += bgH) {
    for (let x = 0; x < DESIGN_W; x += bgW) {
      ctx.drawImage(img, x, y, bgW, bgH);
    }
  }
  ctx.fillStyle = "rgba(0, 30, 60, 0.05)";
  ctx.fillRect(0, 0, DESIGN_W, DESIGN_H);
}

// ── 발판 ─────────────────────────────────────────────────────────────────
// sy는 캐릭터 발 위치에 매핑. 발판 sprite를 sy 약간 위쪽까지 더 그려서 "캐릭터 발이
// 발판 sprite 상단부에 닿는" 시각 위치로 → 사용자가 보이는 곳에 도달하면 안전 판정 일치.
// (이전엔 sy 중심이라 캐릭터가 발판 안으로 잠긴 듯 보였음.)
const TILE_SY_RATIO = 0.7; // sprite 상단부터 70% 지점이 sy
function drawTile(
  ctx: CanvasRenderingContext2D,
  loader: AssetLoader<FrogHopAssetKey>,
  kind: Tile["kind"],
  sx: number,
  sy: number,
  alpha: number,
): void {
  const baseSize = TILE_W;
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = prevAlpha * alpha;
  if (kind === "stone") {
    const img = loader.get("rock");
    const w = baseSize * 1.1;
    const h = baseSize * 0.78;
    if (img) ctx.drawImage(img, sx - w / 2, sy - h * TILE_SY_RATIO, w, h);
    else drawFallbackEllipse(ctx, sx, sy, w * 0.45, "#9ea4ad", "#5e6470");
    ctx.globalAlpha = prevAlpha;
    return;
  }
  const img = loader.get("lotus");
  const scale = kind === "lotusSmall" ? SMALL_LOTUS_SCALE : 1.15;
  const w = baseSize * scale;
  const h = baseSize * 0.78 * scale;
  if (img) ctx.drawImage(img, sx - w / 2, sy - h * TILE_SY_RATIO, w, h);
  else drawFallbackEllipse(ctx, sx, sy, w * 0.5, "#3eb15d", "#1c6630");
  ctx.globalAlpha = prevAlpha;
}

function drawFallbackEllipse(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  rx: number,
  fill: string,
  stroke: string,
): void {
  ctx.beginPath();
  ctx.ellipse(sx, sy, rx, rx * 0.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.stroke();
}

// ── 악어 ─────────────────────────────────────────────────────────────────
function drawCrocodile(
  ctx: CanvasRenderingContext2D,
  loader: AssetLoader<FrogHopAssetKey>,
  sx: number,
  sy: number,
  dir: 1 | -1,
): void {
  const img = loader.get("crocodile");
  const w = TILE_W * 2.3;
  const h = TILE_W * 1.65;
  // 악어도 늪 위에서 머리/등 윗부분만 보이고 아랫부분은 살짝 잠긴다.
  const visibleRatio = 0.78;
  if (img) {
    const srcH = img.naturalHeight * visibleRatio;
    const dstH = h * visibleRatio;
    ctx.save();
    // 악어 이미지가 좌향이라 dir>0(오른쪽 진행) 시 좌우 반전.
    if (dir > 0) {
      ctx.translate(sx, sy);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, img.naturalWidth, srcH, -w / 2, -h * TILE_SY_RATIO, w, dstH);
    } else {
      ctx.drawImage(img, 0, 0, img.naturalWidth, srcH, sx - w / 2, sy - h * TILE_SY_RATIO, w, dstH);
    }
    ctx.restore();
  } else {
    drawFallbackEllipse(ctx, sx, sy, w * 0.5, "#7a3838", "#3b1414");
  }
}

// ── 캐릭터 ───────────────────────────────────────────────────────────────
// 발판 위(landed): frame 0 idle 전체. 수영 중(landed=null): 얼굴(상단 55%)만 그려서
// 몸이 물에 잠긴 듯 보이게. 좌우/앞뒤 hold 시 sprite 시퀀스 반복.
function drawFrog(
  ctx: CanvasRenderingContext2D,
  loader: AssetLoader<FrogHopAssetKey>,
  sx: number,
  sy: number,
  state: GameState,
  perfNow: number,
): void {
  const img = loader.get("frogSheet");
  const w = TILE_W * 0.95;
  const h = TILE_W * 0.95;

  // 점프 중이면 frame 1~8을 점프 진행에 매핑. 정지 시 frame 0 (idle).
  const inJump = state.jump != null;
  let frameIndex = 0;
  let jumpProgress = 0;
  if (inJump && state.jump) {
    jumpProgress = Math.min(
      1,
      Math.max(0, (perfNow - state.jump.startMs) / state.jump.durationMs),
    );
    frameIndex = 1 + Math.min(7, Math.floor(jumpProgress * 8));
  }
  // 점프 호 — sin 곡선으로 sy 위로 살짝 띄움.
  const arcZ = inJump ? Math.sin(Math.PI * jumpProgress) * 50 : 0;

  const flip = state.facingDir === -1;

  if (img) {
    const cellW = img.naturalWidth / FROG_SHEET_COLS;
    const cellH = img.naturalHeight / FROG_SHEET_ROWS;
    const sx0 = (frameIndex % FROG_SHEET_COLS) * cellW;
    const sy0 = Math.floor(frameIndex / FROG_SHEET_COLS) * cellH;

    // 클리핑 — state.bodyVisibleRatio 사용 (늪 위 0.92 ↔ 발판 1.0 사이 lerp).
    // 늪이라 발가락만 살짝 잠김 → 전신 점프 모션이 보이도록.
    const visibleRatio = Math.max(0.85, Math.min(1, state.bodyVisibleRatio));
    const srcH = cellH * visibleRatio;
    const dstH = h * visibleRatio;

    // 발판 위 잔물결 — landed=null(=물 위 점프 중)이면 발 아래 잔물결.
    if (state.landed == null && !inJump) {
      drawFootRipple(ctx, sx, sy, perfNow, false);
    }

    // 점프 호 적용 — sy를 arcZ만큼 위로.
    const drawSy = sy - arcZ;

    ctx.save();
    if (flip) {
      ctx.translate(sx, drawSy);
      ctx.scale(-1, 1);
      ctx.drawImage(img, sx0, sy0, cellW, srcH, -w / 2, -h, w, dstH);
    } else {
      ctx.drawImage(img, sx0, sy0, cellW, srcH, sx - w / 2, drawSy - h, w, dstH);
    }
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.arc(sx, sy - h * 0.5, w * 0.4, 0, Math.PI * 2);
    ctx.fillStyle = "#3eb15d";
    ctx.fill();
    ctx.strokeStyle = "#1c6630";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  void perfNow;
}

// ── 발 주변 잔물결 (늪 위 찰박) ────────────────────────────────────────
// 시간 기반 위상으로 두 개의 ellipse pulse — 확장하며 fade. moving이면 더 강하게.
function drawFootRipple(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  perfNow: number,
  moving: boolean,
): void {
  const period = moving ? 600 : 1100;
  const baseR = (moving ? 28 : 18) * (TILE_W / 140); // TILE_W 비례
  ctx.save();
  ctx.strokeStyle = "#cdeaff";
  ctx.lineWidth = 2;
  for (let phase = 0; phase < 2; phase++) {
    const t = ((perfNow + phase * period * 0.5) % period) / period;
    const alpha = (1 - t) * (moving ? 0.55 : 0.32);
    const r = baseR * (0.45 + t * 0.85);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, r, r * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// ── 착지 splash — 발판 도착 순간 찰박 ────────────────────────────────────
// 빠르게 확장하는 ellipse 2개 + 사방으로 튀는 작은 물방울 6개.
function drawLandingSplash(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  elapsed: number,
): void {
  const t = Math.min(1, elapsed / SPLASH_MS);
  const baseR = (TILE_W / 140) * 16;
  ctx.save();
  // 큰 잔물결 ring
  ctx.strokeStyle = "#cdeaff";
  ctx.lineWidth = 3;
  const r1 = baseR + t * baseR * 4;
  ctx.globalAlpha = (1 - t) * 0.85;
  ctx.beginPath();
  ctx.ellipse(sx, sy + 4, r1, r1 * 0.4, 0, 0, Math.PI * 2);
  ctx.stroke();
  // 작은 ring
  const r2 = baseR * 0.5 + t * baseR * 2.4;
  ctx.globalAlpha = (1 - t) * 0.6;
  ctx.beginPath();
  ctx.ellipse(sx, sy + 6, r2, r2 * 0.35, 0, 0, Math.PI * 2);
  ctx.stroke();
  // 물방울들 (사방으로 튀는)
  ctx.fillStyle = "#cdeaff";
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + 0.4;
    const distance = baseR * 0.7 + t * baseR * 3;
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance * 0.45 - t * 14; // 살짝 위로 튐
    const dropR = baseR * 0.18 * (1 - t);
    if (dropR > 0.5) {
      ctx.globalAlpha = (1 - t) * 0.85;
      ctx.beginPath();
      ctx.arc(sx + dx, sy + 2 + dy, dropR, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// ── 풍덩 ──────────────────────────────────────────────────────────────────
function drawSplash(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  elapsed: number,
): void {
  const t = Math.min(1, elapsed / 600);
  const radius = 14 + t * 60;
  const alpha = 1 - t;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = "#cdeaff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(sx, sy, radius, radius * 0.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(sx, sy, radius * 0.6, radius * 0.3, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

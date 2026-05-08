// ─────────────────────────────────────────────────────────────────────────────
// FROG_HOP 한 프레임 렌더링.
//
// 시점:  탑다운 정렬 (SKEW_X=0). row+1 = 화면 위, col+1 = 화면 오른쪽.
// 카메라: col은 항상 가운데(START_COL=4) 고정. row만 캐릭터 따라 위/아래 이동.
//   → 9칸이 화면 가로에 다 들어가므로 카메라 col 추적 불필요.
//   → 흐름에 떠밀려 캐릭터가 col 0~8 사이를 좌우로 흐를 때 시각적으로 인지 가능
//     (이전엔 카메라가 effective col을 따라가 캐릭터가 화면 중앙에 고정되어 있었음).
// 그리기 순서: 배경 → 발판 → 악어 → 캐릭터(점프 호) → 팝업/HUD.
// ─────────────────────────────────────────────────────────────────────────────

import {
  CAMERA_CX,
  CAMERA_CY,
  DESIGN_H,
  DESIGN_W,
  JUMP_ARC_HEIGHT_PX,
  SMALL_LOTUS_SCALE,
  START_COL,
  TILE_W,
  VISIBLE_ROWS,
} from "../core/constants";
import { worldOf } from "../core/coords";
import { crocCurrentCol, tileCurrentCol } from "../core/mapGenerator";
import type { GameState } from "../core/types";
import type { AssetLoader } from "./AssetLoader";
import type { FrogHopAssetKey } from "./assetRegistry";

// frog_jump.png는 3x3 시트 = 9프레임. 1행1열을 정상 idle, 나머지 8프레임을 점프 시퀀스로 사용.
const FROG_SHEET_COLS = 3;
const FROG_SHEET_ROWS = 3;

interface RenderOpts {
  ctx: CanvasRenderingContext2D;
  state: GameState;
  loader: AssetLoader<FrogHopAssetKey>;
  perfNow: number;
}

// 캐릭터의 effective world 위치 — 점프 중엔 from/to 보간, 평소엔 (col + drift, row).
function frogEffectivePos(state: GameState, perfNow: number): {
  col: number;
  row: number;
  jumpProgress: number; // 0..1, jump 중일 때만 의미 있음
  arcZ: number; // 화면 y에서 추가로 위로 띄울 px (점프 호)
} {
  if (state.jump) {
    const t = Math.min(
      1,
      Math.max(0, (perfNow - state.jump.startMs) / state.jump.durationMs),
    );
    const col = state.jump.fromCol + (state.jump.toCol - state.jump.fromCol) * t;
    const row = state.jump.fromRow + (state.jump.toRow - state.jump.fromRow) * t;
    // 사인 호 — 0 → max → 0
    const arcZ = JUMP_ARC_HEIGHT_PX * Math.sin(Math.PI * t);
    return { col, row, jumpProgress: t, arcZ };
  }
  return {
    col: state.col + state.driftCol,
    row: state.row,
    jumpProgress: 0,
    arcZ: 0,
  };
}

export function renderFrame({ ctx, state, loader, perfNow }: RenderOpts): void {
  // 캔버스 dim — design 좌표계로 그리고 외부 transform: scale로 늘어남.
  ctx.save();
  ctx.imageSmoothingEnabled = false; // voxel 픽셀 보존

  // 화면 흔들림 (사망 풍덩)
  let shakeX = 0;
  let shakeY = 0;
  if (state.shakeUntil > perfNow) {
    const remaining = state.shakeUntil - perfNow;
    const intensity = Math.min(1, remaining / 400) * 6;
    shakeX = (Math.random() - 0.5) * 2 * intensity;
    shakeY = (Math.random() - 0.5) * 2 * intensity;
  }
  ctx.translate(shakeX, shakeY);

  // 캐릭터의 effective 위치 — 점프 보간 또는 (state.col + driftCol).
  const frog = frogEffectivePos(state, perfNow);

  // 카메라 — col 가운데 고정, row만 캐릭터 따라감.
  // (캐릭터가 흐름에 떠밀리면 화면 좌/우로 시각적으로 흘러가야 사용자가 인지 가능)
  const camCol = START_COL;
  const camRow = frog.row;

  // ── 배경 (camRow 기준 시차) ──
  drawBackground(ctx, camCol, camRow, loader);

  // ── 발판/악어 — 카메라 row 기준 표시 범위 ──
  const minRow = Math.max(0, Math.floor(camRow) - 6);
  const maxRow = Math.floor(camRow) + VISIBLE_ROWS;

  // 멀리 있는 row(큰 idx) 먼저 → 가까운 row가 위에 그려지도록.
  for (let rIdx = maxRow; rIdx >= minRow; rIdx--) {
    const row = state.rows.get(rIdx);
    if (!row) continue;

    for (const tile of row.tiles) {
      const col = tileCurrentCol(row, tile, perfNow);
      const { sx, sy } = worldToScreen(col, rIdx, camCol, camRow);
      drawTile(ctx, loader, tile.kind, sx, sy);
    }

    for (const c of row.crocs) {
      const col = crocCurrentCol(row, c, perfNow);
      const { sx, sy } = worldToScreen(col, rIdx, camCol, camRow);
      drawCrocodile(ctx, loader, sx, sy, row.flowDir);
    }
  }

  // ── 캐릭터 ──
  if (!state.dead) {
    const { sx, sy } = worldToScreen(frog.col, frog.row, camCol, camRow);
    drawFrog(ctx, loader, sx, sy - frog.arcZ, frog.jumpProgress, state);
  }

  // ── 사망 풍덩 ──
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

  // ── 점수 팝업 ──
  for (const p of state.scorePopups) {
    const elapsed = perfNow - p.startMs;
    const t = elapsed / p.duration;
    const alpha = 1 - t;
    const { sx, sy } = worldToScreen(p.col, p.row, camCol, camRow);
    drawScorePopup(ctx, p.text, sx, sy - 30 - t * 40, p.color, alpha);
  }

  // ── 콤보 팝업 (화면 중앙 살짝 좌측) ──
  for (const p of state.comboPopups) {
    const elapsed = perfNow - p.startMs;
    const t = elapsed / p.duration;
    const alpha = 1 - t * 0.6;
    drawComboPopup(
      ctx,
      p.text,
      DESIGN_W / 2 - 80,
      DESIGN_H / 2 - 20 - t * 30,
      p.color,
      alpha,
    );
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

// ── 배경 — 카메라 따라 시차 스크롤 ────────────────────────────────────────
function drawBackground(
  ctx: CanvasRenderingContext2D,
  camCol: number,
  camRow: number,
  loader: AssetLoader<FrogHopAssetKey>,
): void {
  const img = loader.get("back");
  const camW = worldOf(camCol, camRow);

  if (!img) {
    // fallback — 단색 물.
    ctx.fillStyle = "#3aa9d6";
    ctx.fillRect(0, 0, DESIGN_W, DESIGN_H);
    return;
  }

  // 배경 이미지를 카메라에 맞춰 타일링. 가로 폭/세로 폭을 적당히 잡고 반복.
  const bgW = img.naturalWidth || 414;
  const bgH = img.naturalHeight || 231;
  // 카메라 world 좌표를 배경 좌표로 매핑 — 1:1로 따라가지만 시차감 위해 약하게 (0.6).
  const parallax = 0.6;
  const offsetX = ((-camW.wx * parallax) % bgW + bgW) % bgW;
  const offsetY = ((-camW.wy * parallax) % bgH + bgH) % bgH;

  // 시작점을 음수 한 칸으로 잡아서 화면 전체 채움.
  for (let y = offsetY - bgH; y < DESIGN_H; y += bgH) {
    for (let x = offsetX - bgW; x < DESIGN_W; x += bgW) {
      ctx.drawImage(img, x, y, bgW, bgH);
    }
  }

  // 가독성 위해 살짝 어둡게 덮음.
  ctx.fillStyle = "rgba(0, 30, 60, 0.05)";
  ctx.fillRect(0, 0, DESIGN_W, DESIGN_H);
}

// ── 발판 ─────────────────────────────────────────────────────────────────
// 한 칸을 살짝 넘어서는 크기로 그려서 발판이 충분히 큼직해 보이게 (1.05~1.15배).
// 충돌 판정(TILE_HIT_RANGE 0.7)과 시각 크기를 맞춰 "밟은 것 같은데 죽음" 빈도 줄임.
function drawTile(
  ctx: CanvasRenderingContext2D,
  loader: AssetLoader<FrogHopAssetKey>,
  kind: "stone" | "lotus" | "lotusSmall",
  sx: number,
  sy: number,
): void {
  const baseSize = TILE_W;
  if (kind === "stone") {
    const img = loader.get("rock");
    const w = baseSize * 1.1;
    const h = baseSize * 0.78;
    if (img) {
      ctx.drawImage(img, sx - w / 2, sy - h / 2, w, h);
    } else {
      drawFallbackEllipse(ctx, sx, sy, w * 0.45, "#9ea4ad", "#5e6470");
    }
    return;
  }
  // lotus / lotusSmall — 같은 이미지 scale만 다르게. 큰 잎은 한 칸 살짝 초과.
  const img = loader.get("lotus");
  const scale = kind === "lotusSmall" ? SMALL_LOTUS_SCALE : 1.15;
  const w = baseSize * scale;
  const h = baseSize * 0.78 * scale;
  if (img) {
    ctx.drawImage(img, sx - w / 2, sy - h / 2, w, h);
  } else {
    drawFallbackEllipse(ctx, sx, sy, w * 0.5, "#3eb15d", "#1c6630");
  }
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
  flowDir: 1 | -1,
): void {
  const img = loader.get("crocodile");
  const w = TILE_W * 1.35;
  const h = TILE_W * 0.95;
  if (img) {
    ctx.save();
    if (flowDir < 0) {
      // 좌향 흐름이면 좌우 반전.
      ctx.translate(sx, sy);
      ctx.scale(-1, 1);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
      return;
    }
    ctx.drawImage(img, sx - w / 2, sy - h / 2, w, h);
    ctx.restore();
  } else {
    drawFallbackEllipse(ctx, sx, sy, w * 0.5, "#7a3838", "#3b1414");
  }
}

// ── 캐릭터 (frog) ────────────────────────────────────────────────────────
function drawFrog(
  ctx: CanvasRenderingContext2D,
  loader: AssetLoader<FrogHopAssetKey>,
  sx: number,
  sy: number,
  jumpProgress: number,
  state: GameState,
): void {
  const img = loader.get("frogSheet");
  const w = TILE_W * 0.95;
  const h = TILE_W * 0.95;

  // 점프 시 좌우 반전 — 점프 방향이 LEFT면 flip.
  const isLeftJump =
    state.jump && state.jump.toCol < state.jump.fromCol ? true : false;

  if (img) {
    // 시트는 3x3. jumpProgress=0이면 (0,0) idle, jumping이면 0..1 → 1..8 frame index.
    let frameIndex = 0;
    if (state.jump) {
      // 1..8 매핑 (idle=0 제외).
      frameIndex = 1 + Math.min(7, Math.floor(jumpProgress * 8));
    }
    const cellW = img.naturalWidth / FROG_SHEET_COLS;
    const cellH = img.naturalHeight / FROG_SHEET_ROWS;
    const sx0 = (frameIndex % FROG_SHEET_COLS) * cellW;
    const sy0 = Math.floor(frameIndex / FROG_SHEET_COLS) * cellH;

    ctx.save();
    if (isLeftJump) {
      ctx.translate(sx, sy);
      ctx.scale(-1, 1);
      ctx.drawImage(img, sx0, sy0, cellW, cellH, -w / 2, -h, w, h);
    } else {
      ctx.drawImage(img, sx0, sy0, cellW, cellH, sx - w / 2, sy - h, w, h);
    }
    ctx.restore();
  } else {
    // fallback — 초록 원
    ctx.beginPath();
    ctx.arc(sx, sy - h * 0.5, w * 0.4, 0, Math.PI * 2);
    ctx.fillStyle = "#3eb15d";
    ctx.fill();
    ctx.strokeStyle = "#1c6630";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

// ── 풍덩 이펙트 ──────────────────────────────────────────────────────────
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

// ── 점수/콤보 팝업 ───────────────────────────────────────────────────────
function drawScorePopup(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  alpha: number,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = "bold 22px Pretendard, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(0,0,0,0.7)";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawComboPopup(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  alpha: number,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = "bold 44px Pretendard, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 6;
  ctx.strokeStyle = "rgba(0,0,0,0.8)";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}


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
  TILE_H,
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

  // ── 격자 row 가로 stripe — 짝수 row에 살짝 어두운 overlay (행 구분 시각화) ──
  // 카메라 중심으로 ctx.rotate 적용 → fillRect가 회전된 strip으로 화면에 나타남.
  ctx.save();
  ctx.translate(CAMERA_CX, CAMERA_CY);
  ctx.rotate(CAM_ROT_RAD);
  ctx.translate(-CAMERA_CX, -CAMERA_CY);
  ctx.fillStyle = "rgba(0,0,0,0.08)";
  const camWorld = worldOf(camCol, camRow);
  for (let rIdx = minRow; rIdx <= maxRow; rIdx++) {
    if (rIdx % 2 !== 0) continue;
    const rowWorld = worldOf(camCol, rIdx);
    const baseY = rowWorld.wy - camWorld.wy + CAMERA_CY;
    ctx.fillRect(-DESIGN_W, baseY - TILE_H, DESIGN_W * 3, TILE_H);
  }
  ctx.restore();

  for (let rIdx = maxRow; rIdx >= minRow; rIdx--) {
    const row = state.rows.get(rIdx);
    if (!row) continue;

    // 1) 악어 먼저 — 발판이 위로 덮어 그려져 악어가 발판 뒤로 지나가는 시각.
    for (const c of row.crocs) {
      const dCol = wrapShortestCol(c.col, camCol);
      if (Math.abs(dCol) > colHalf) continue;
      const { sx, sy } = worldToScreen(camCol + dCol, rIdx, camCol, camRow);
      // 악어 발밑 잔물결 — sprite 그리기 전에 깔아 악어가 위로 덮음.
      drawCrocRipple(ctx, sx, sy - TILE_H * 0.4, perfNow, c.col);
      drawCrocodile(ctx, loader, sx, sy, c.dir, c.tint);
    }

    // 2) 그 위에 발판 — 악어가 발판 col을 지날 때 발판이 가려줌.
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
  }

  // 캐릭터 — 점프 중이면 from/to 사이 보간된 col/row로 그림.
  // landed 상태에서 lotus 위면 lotus 시각 col(소수)로 따라가 lotus와 시각 일치.
  if (!state.dead) {
    let drawCol = state.col;
    let drawRow = state.row;
    if (state.jump) {
      const t = Math.min(
        1,
        Math.max(0, (perfNow - state.jump.startMs) / state.jump.durationMs),
      );
      // smoothstep ease-in-out — 시작/착지에서 가속·감속이 자연스럽게.
      // (sprite 시퀀스/sin 호 자체는 raw t 사용 — 그쪽은 시간 균등이 자연스러움.)
      const eased = t * t * (3 - 2 * t);
      const colDiff = state.jump.toCol - state.jump.fromCol;
      if (Math.abs(colDiff) > COLS / 2) {
        drawCol = state.jump.toCol;
      } else {
        drawCol = state.jump.fromCol + colDiff * eased;
      }
      drawRow =
        state.jump.fromRow + (state.jump.toRow - state.jump.fromRow) * eased;
    } else if (state.landed && state.landed.kind !== "stone") {
      // lotus 위에 있을 때 — lotus의 부드러운 시각 col을 캐릭터에도 적용해 같이 흐르게 보임.
      const landedRow = state.rows.get(state.landed.rowIdx);
      const landedTile = landedRow?.tiles.find(
        (t) => Math.abs(t.baseCol - state.landed!.tileBaseCol) < 0.001,
      );
      if (landedRow && landedTile) {
        drawCol = tileCurrentCol(landedRow, landedTile, perfNow);
      }
    }
    const { sx, sy } = worldToScreen(drawCol, drawRow, camCol, camRow);
    drawFrog(ctx, loader, sx, sy, state, perfNow);
  }

  // 착지 splash 제거 — 사용자 요청. drawFootRipple만 개구리 몸 위치에 표시.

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

// ── 카메라 회전 (Crossy Road 스타일) ─────────────────────────────────────
// 카메라 중심으로 +10° 회전 — sprite 자체는 직립이고 위치만 회전.
// 가로 row 라인이 좌상→우하 대각선으로 보임. 게임 로직(col/row)엔 영향 X (시각만).
const CAM_ROT_RAD = (10 * Math.PI) / 180;
const CAM_ROT_COS = Math.cos(CAM_ROT_RAD);
const CAM_ROT_SIN = Math.sin(CAM_ROT_RAD);

function worldToScreen(
  col: number,
  row: number,
  camCol: number,
  camRow: number,
): { sx: number; sy: number } {
  const cam = worldOf(camCol, camRow);
  const w = worldOf(col, row);
  const dx = w.wx - cam.wx;
  const dy = w.wy - cam.wy;
  return {
    sx: dx * CAM_ROT_COS - dy * CAM_ROT_SIN + CAMERA_CX,
    sy: dx * CAM_ROT_SIN + dy * CAM_ROT_COS + CAMERA_CY,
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
// sy는 캐릭터 발 위치에 매핑. lotus는 1.15(=발판 하단이 sy 위로 0.15h만큼) — row 중앙 가깝게.
// stone은 더 위로(=1.25) — 무거운 바위가 row 중앙에 떠 있는 느낌.
const TILE_SY_RATIO = 1.15;
const STONE_SY_RATIO = 1.25;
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
    const w = baseSize * 0.9;
    const h = baseSize * 0.62;
    if (img) ctx.drawImage(img, sx - w / 2, sy - h * STONE_SY_RATIO, w, h);
    else drawFallbackEllipse(ctx, sx, sy, w * 0.45, "#9ea4ad", "#5e6470");
    ctx.globalAlpha = prevAlpha;
    return;
  }
  // lotusDark(영구, 진한 초록) / lotusLight(fade, 기본색).
  // dark는 brightness 낮춰 진하게, light는 원본 sprite 그대로.
  const img = loader.get("lotus");
  const w = baseSize * 0.95;
  const h = baseSize * 0.62 * 0.95;
  if (img) {
    if (kind === "lotusDark") {
      ctx.save();
      ctx.filter = "brightness(0.65) saturate(1.35)";
      ctx.drawImage(img, sx - w / 2, sy - h * TILE_SY_RATIO, w, h);
      ctx.restore();
    } else {
      ctx.drawImage(img, sx - w / 2, sy - h * TILE_SY_RATIO, w, h);
    }
  } else {
    const fill = kind === "lotusDark" ? "#1c6630" : "#5fcf76";
    const stroke = kind === "lotusDark" ? "#0f3818" : "#1c6630";
    drawFallbackEllipse(ctx, sx, sy, w * 0.5, fill, stroke);
  }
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
  tint: number,
): void {
  const img = loader.get("crocodile");
  // 가로 폭 기준 + 자연 비율 자동 — 이미지 교체에도 비율 안 깨짐.
  const w = TILE_W * 1.7;
  const naturalAspect =
    img && img.naturalWidth > 0 ? img.naturalHeight / img.naturalWidth : 0.35;
  const h = w * naturalAspect;
  // 전체 sprite 표시 — 발/꼬리 잘리지 않음.
  const visibleRatio = 1.0;
  // tint(0..1) → 색·밝기에 단조 매핑. tint↑ → 더 어둡고 진한 = 더 빠른 악어 (위험 시각화).
  // 색조는 청록~짙은초록 사이에서만 변형해 일관성 유지.
  const hueDeg = -10 + tint * 35; // -10 ~ +25 (완만한 청록/초록 변형)
  const sat = 0.85 + tint * 0.55; // 0.85 ~ 1.4 — tint↑ = 진한
  const bri = 1.1 - tint * 0.6; // 1.1 ~ 0.5 — tint↑ = 어두움
  if (img) {
    const srcH = img.naturalHeight * visibleRatio;
    const dstH = h * visibleRatio;
    // 악어를 row 격자 영역의 중앙보다 살짝 위로 — 다리 잘리지 않게.
    const centerSy = sy - TILE_H * 0.55;
    ctx.save();
    ctx.filter = `hue-rotate(${hueDeg.toFixed(1)}deg) saturate(${sat.toFixed(2)}) brightness(${bri.toFixed(2)})`;
    // 악어 중심으로 translate → row 기울기(+15°) 회전 → dir>0면 좌우 flip → 중앙 기준 그리기.
    ctx.translate(sx, centerSy);
    ctx.rotate(CAM_ROT_RAD);
    if (dir > 0) ctx.scale(-1, 1);
    ctx.drawImage(img, 0, 0, img.naturalWidth, srcH, -w / 2, -dstH / 2, w, dstH);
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

  // 점프 중 frame 매핑 — 시트가 너무 많은 프레임이라 stop-motion이 빨리 지나가 인지 X.
  // 사용자 지정 4 frame [1,3,4,6] (사용자 1-indexed 2,4,5,7)만 사용. 끝(0.85~)에는
  // frame 0(idle)로 전환해 착지와 자연스럽게 연결.
  const JUMP_FRAMES = [1, 3, 4, 6];
  const inJump = state.jump != null;
  let frameIndex = 0;
  let jumpProgress = 0;
  if (inJump && state.jump) {
    jumpProgress = Math.min(
      1,
      Math.max(0, (perfNow - state.jump.startMs) / state.jump.durationMs),
    );
    if (jumpProgress < 0.85) {
      const seqIdx = Math.min(
        JUMP_FRAMES.length - 1,
        Math.floor((jumpProgress / 0.85) * JUMP_FRAMES.length),
      );
      frameIndex = JUMP_FRAMES[seqIdx];
    } else {
      frameIndex = 0; // 점프 마지막 — idle 자세로 미리 전환
    }
  }
  // 점프 호 — sin 곡선으로 sy 위로 살짝 띄움.
  const arcZ = inJump ? Math.sin(Math.PI * jumpProgress) * 50 : 0;

  const flip = state.facingDir === -1;

  if (img) {
    const cellW = img.naturalWidth / FROG_SHEET_COLS;
    const cellH = img.naturalHeight / FROG_SHEET_ROWS;
    const sx0 = (frameIndex % FROG_SHEET_COLS) * cellW;
    const sy0 = Math.floor(frameIndex / FROG_SHEET_COLS) * cellH;

    // 클리핑 — state.bodyVisibleRatio (늪 위 0.7 ↔ 발판 1.0 사이 lerp).
    // sprite를 위쪽(=물 위, alpha 1.0)과 아래쪽(=물 속, alpha 낮음) 두 영역으로 나눠 그림.
    // 잘리는 게 아니라 잠긴 부분이 흐려져 "물 속" 시각 cue.
    const upperRatio = Math.max(0.65, Math.min(1, state.bodyVisibleRatio));
    const upperSrcH = cellH * upperRatio;
    const upperDstH = h * upperRatio;
    const lowerSrcH = cellH - upperSrcH;
    const lowerDstH = h - upperDstH;

    // 점프 호 — sy를 arcZ만큼 위로.
    const drawSy = sy - arcZ;

    // 잔물결 — sprite 그리기 전에 그려서 개구리가 splash 위로 올라오게 (z-index 개구리 > splash).
    if (state.landed == null && !inJump) {
      drawFootRipple(ctx, sx, sy - h * 0.4, perfNow, false);
    }

    ctx.save();
    if (flip) {
      ctx.translate(sx, drawSy);
      ctx.scale(-1, 1);
      // 위쪽 — 그대로
      ctx.drawImage(img, sx0, sy0, cellW, upperSrcH, -w / 2, -h, w, upperDstH);
      // 아래쪽 — 물 속, alpha 낮춰 흐리게
      if (lowerSrcH > 0) {
        ctx.globalAlpha = 0.35;
        ctx.drawImage(
          img,
          sx0,
          sy0 + upperSrcH,
          cellW,
          lowerSrcH,
          -w / 2,
          -h + upperDstH,
          w,
          lowerDstH,
        );
      }
    } else {
      ctx.drawImage(img, sx0, sy0, cellW, upperSrcH, sx - w / 2, drawSy - h, w, upperDstH);
      if (lowerSrcH > 0) {
        ctx.globalAlpha = 0.35;
        ctx.drawImage(
          img,
          sx0,
          sy0 + upperSrcH,
          cellW,
          lowerSrcH,
          sx - w / 2,
          drawSy - h + upperDstH,
          w,
          lowerDstH,
        );
      }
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

// ── 악어 발밑 잔물결 (wake) ────────────────────────────────────────────
// 악어가 헤엄치며 만드는 wake. 악어 sprite 폭(≈1.7 col=212px)보다 크게 그려야
// sprite 가장자리 너머로 보임. seedOffset(=c.col)로 phase 분산.
function drawCrocRipple(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  perfNow: number,
  seedOffset: number,
): void {
  const period = 1400;
  const baseR = (TILE_W / 140) * 50; // 충분히 커야 sprite 너머로 보임
  ctx.save();
  ctx.strokeStyle = "#cdeaff";
  ctx.lineWidth = 2;
  const phase = (perfNow + seedOffset * 73) % period;
  const t = phase / period;
  // 메인 ring
  const r1 = baseR * (0.5 + t * 1.4);
  ctx.globalAlpha = (1 - t) * 0.55;
  ctx.beginPath();
  ctx.ellipse(sx, sy, r1, r1 * 0.32, 0, 0, Math.PI * 2);
  ctx.stroke();
  // 보조 ring (위상 0.5 어긋남) — 끊김 없이 잔잔한 흐름.
  const t2 = ((phase + period * 0.5) % period) / period;
  const r2 = baseR * (0.5 + t2 * 1.4);
  ctx.globalAlpha = (1 - t2) * 0.4;
  ctx.beginPath();
  ctx.ellipse(sx, sy + 2, r2, r2 * 0.3, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// ── 늪 위 ripple (큰 splash 형태 — rings + droplets) ─────────────────────
// 호출자가 sx, sy(=개구리 몸 정중앙)에 그림. 시간 기반 위상으로 확장하며 fade,
// 무한 loop. drawLandingSplash와 같은 비주얼이지만 일회성이 아닌 연속.
function drawFootRipple(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  perfNow: number,
  _moving: boolean,
): void {
  const period = 1300;
  const baseR = (TILE_W / 140) * 18;
  ctx.save();
  ctx.strokeStyle = "#cdeaff";
  ctx.lineWidth = 3;
  // 두 ring을 위상 다르게 동시에 — 잠깐의 정적 시간에도 ring이 끊기지 않음.
  for (let phase = 0; phase < 2; phase++) {
    const t = ((perfNow + phase * period * 0.5) % period) / period;
    // 큰 ring
    const r1 = baseR + t * baseR * 4;
    ctx.globalAlpha = (1 - t) * 0.6;
    ctx.beginPath();
    ctx.ellipse(sx, sy, r1, r1 * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();
    // 작은 ring
    const r2 = baseR * 0.5 + t * baseR * 2.4;
    ctx.globalAlpha = (1 - t) * 0.45;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, r2, r2 * 0.35, 0, 0, Math.PI * 2);
    ctx.stroke();
    // 물방울들 (사방으로 튀는)
    ctx.fillStyle = "#cdeaff";
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + 0.4 + phase * 0.5;
      const distance = baseR * 0.7 + t * baseR * 3;
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance * 0.45 - t * 10;
      const dropR = baseR * 0.16 * (1 - t);
      if (dropR > 0.5) {
        ctx.globalAlpha = (1 - t) * 0.7;
        ctx.beginPath();
        ctx.arc(sx + dx, sy + dy, dropR, 0, Math.PI * 2);
        ctx.fill();
      }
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

// ─────────────────────────────────────────────────────────────────────────────
// 게임 좌표 (col, row) ↔ 화면 좌표 (sx, sy) 변환.
//
// 카메라가 항상 캐릭터를 화면 중앙에 두므로 변환 결과에서 카메라 위치를 빼준다.
// 기본 변환:
//   wx = col * TILE_W + row * SKEW_X
//   wy = -row * TILE_H            (row 증가 = 위로)
// 화면 좌표는 카메라 캐릭터 (cameraCol, cameraRow) 기준 평행 이동:
//   sx = (wx - camWx) + DESIGN_W/2
//   sy = (wy - camWy) + DESIGN_H/2
// ─────────────────────────────────────────────────────────────────────────────

import {
  CAMERA_CX,
  CAMERA_CY,
  SKEW_X,
  TILE_H,
  TILE_W,
} from "./constants";

export function worldOf(col: number, row: number): { wx: number; wy: number } {
  return {
    wx: col * TILE_W + row * SKEW_X,
    wy: -row * TILE_H,
  };
}

export function screenOf(
  col: number,
  row: number,
  cameraCol: number,
  cameraRow: number,
): { sx: number; sy: number } {
  const cam = worldOf(cameraCol, cameraRow);
  const w = worldOf(col, row);
  return {
    sx: w.wx - cam.wx + CAMERA_CX,
    sy: w.wy - cam.wy + CAMERA_CY,
  };
}

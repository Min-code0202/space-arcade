// 사과게임 그리드 — 10×17 사과, 각 1~9 숫자.
// 시드 기반 생성 → 모든 플레이어 같은 그리드 (공정성).
//
// 셀 좌표: (col, row), 0-indexed. col 0..9, row 0..16.
// removed=true인 셀은 더 이상 선택 불가 + 합 계산 제외 + 시각적으로 사라짐.

import { GRID_COLS, GRID_ROWS, APPLE_VALUE_RANGE } from './constants'
import { SeededRandom } from './SeededRandom'

export interface Apple {
  col: number
  row: number
  value: number      // 1~9
  removed: boolean   // 제거됐는지
}

export type Grid = Apple[]

/** 시드 → 결정론적 170개 사과 그리드 생성. */
export function generateGrid(seed: number): Grid {
  const rng = new SeededRandom(seed)
  const grid: Grid = []
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      grid.push({
        col,
        row,
        value: rng.nextInt(APPLE_VALUE_RANGE[0], APPLE_VALUE_RANGE[1]),
        removed: false,
      })
    }
  }
  return grid
}

/** 인덱스 ↔ 좌표 변환 헬퍼 */
export const idx = (col: number, row: number) => row * GRID_COLS + col
export const cellAt = (grid: Grid, col: number, row: number): Apple | undefined =>
  grid[idx(col, row)]

/**
 * 사각형 영역 (col1,row1)~(col2,row2) 안의 미제거 사과들 합 + 사과 목록 반환.
 * 좌표 순서 무관 — 정규화 처리.
 */
export interface SelectionResult {
  sum: number
  apples: Apple[]   // 사각형 안의 미제거 사과들
  bounds: { c1: number; c2: number; r1: number; r2: number }   // 정규화된 경계
}

export function evaluateSelection(
  grid: Grid,
  col1: number, row1: number,
  col2: number, row2: number,
): SelectionResult {
  const c1 = Math.min(col1, col2)
  const c2 = Math.max(col1, col2)
  const r1 = Math.min(row1, row2)
  const r2 = Math.max(row1, row2)

  const apples: Apple[] = []
  let sum = 0
  for (let row = r1; row <= r2; row++) {
    for (let col = c1; col <= c2; col++) {
      const a = cellAt(grid, col, row)
      if (a && !a.removed) {
        apples.push(a)
        sum += a.value
      }
    }
  }
  return { sum, apples, bounds: { c1, c2, r1, r2 } }
}

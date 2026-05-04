// 역병 약제사 (PLAGUE_APOTHECARY) 상수.
// 컨셉: 1665 런던 대역병 시기 약방 견습공 — 60초 안에 처방전(합 = 10 dram)을 가능한 많이 조제.
// 약병(vial) 영역 선택 → 합 = 10 → 처방 완성 + 제거.
//
// 가로 17 × 세로 10으로 swap — 16:9 게임 박스에 자연스럽게 맞춤.
export const GRID_COLS = 17
export const GRID_ROWS = 10
export const VIAL_COUNT = GRID_COLS * GRID_ROWS   // 170

export const ROUND_DURATION_MS = 60_000

// 약병 dram 분포 — 1~9.
export const VIAL_VALUE_RANGE = [1, 9] as const

// TARGET 합은 이제 시드 기반으로 페이즈마다 동적 변경 — game/targetSequence.ts 참조.
// (기존 사과게임 원작은 항상 10 — 저작권 회피 + 변화감 위해 8~14 범위에서 시드별 시퀀스)

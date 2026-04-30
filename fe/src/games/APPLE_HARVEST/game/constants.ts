// 사과게임 (APPLE_HARVEST) 상수.
// 원작 (사과게임 2024 한국 바이럴) — 10열 × 17행 = 170개 사과, 각 1~9 숫자.
// 사각형 영역 선택 → 합 = 10 → 제거. 60초 동안 최대한 많이 제거.

export const GRID_COLS = 10
export const GRID_ROWS = 17
export const APPLE_COUNT = GRID_COLS * GRID_ROWS   // 170

export const ROUND_DURATION_MS = 60_000

// 합 = TARGET_SUM 일 때 제거. 원작은 10.
export const TARGET_SUM = 10

// 사과 숫자 분포 — 원작은 1~9 균등에 가까움. 1/9가 약간 적음 (게임 밸런스).
// 시드 기반 random으로 분포 생성.
export const APPLE_VALUE_RANGE = [1, 9] as const

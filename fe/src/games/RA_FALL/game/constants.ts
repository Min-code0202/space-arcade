// RA_FALL — "라 떨구기" — 이집트 사수가 60초간 태양 표적 명중.
//
// 컨셉: 좌측 활(고정) → 드래그로 활시위 당김(거리=파워, 방향=각도) → 놓으면 화살 발사.
// 화살은 중력(약한) 적용 포물선. 우측 영역에 동적 표적이 spawn → 명중 시 ring 점수.
// 양궁 룰 (10ring) — 정중앙 작을수록 고득점. 콤보 연속 명중 시 보너스 multiplier.

// 캔버스 (16:9, 다른 게임과 동일)
export const CANVAS_W = 960
export const CANVAS_H = 540

// 활 위치 (좌측 하단 고정)
export const BOW_X = 130
export const BOW_Y = 380
export const BOW_RADIUS = 32          // 활 그라픽 반경 (드래그 hit zone)

// 드래그
export const MAX_DRAG_DIST = 180      // 드래그 거리 cap (이상은 같은 파워)
export const MIN_DRAG_DIST = 5        // 짧은 드래그도 발사 (사용자 피드백)

// 화살
export const ARROW_SPEED_MAX = 1100   // px/s — MAX_DRAG_DIST일 때 초기 속도
export const ARROW_GRAVITY   = 720    // px/s² — 약한 중력
export const ARROW_LIFETIME  = 2.4    // s — 화면 밖이거나 미명중 후 자동 정리
export const ARROW_LENGTH    = 48     // 화살 그라픽 길이 (가시성 ↑)

// 표적
export const TARGET_AREA_LEFT  = 360
export const TARGET_AREA_RIGHT = 920
export const TARGET_AREA_TOP   = 80
export const TARGET_AREA_BOT   = 440
export const TARGET_RADIUS_MIN = 28
export const TARGET_RADIUS_MAX = 56
export const TARGET_LIFETIME_MIN_S = 2.5    // 표적이 화면에 머무는 시간
export const TARGET_LIFETIME_MAX_S = 4.5
export const TARGET_RING_COUNT     = 10     // 양궁 표준 10ring

// spawn
// 동시에 화면에 떠있는 표적 최대치 (랜덤 1~MAX). spawn 간격은 시드로 결정.
export const TARGET_MAX_CONCURRENT = 4
export const TARGET_SPAWN_INTERVAL_MIN_S = 0.6
export const TARGET_SPAWN_INTERVAL_MAX_S = 1.4

// 표적 이동 — 동적 (좌우 swing)
export const TARGET_MOVE_AMPLITUDE = 60     // px (중심 기준 ±)
export const TARGET_MOVE_PERIOD_MIN_S = 1.6
export const TARGET_MOVE_PERIOD_MAX_S = 3.2

// 점수 (양궁 ring 1~10, 정중앙 = 10점)
export function ringScore(ringIndex: number): number {
  // ringIndex 0 = 정중앙(10점), 9 = 가장 바깥(1점)
  return Math.max(1, 10 - ringIndex)
}

// 콤보 multiplier (연속 명중)
export const COMBO_MULTIPLIER_STEP = 0.05    // 콤보 1당 +5%
export const COMBO_MULTIPLIER_CAP  = 2.0     // 최대 2배

// 라운드 길이
export const ROUND_DURATION_MS = 60_000

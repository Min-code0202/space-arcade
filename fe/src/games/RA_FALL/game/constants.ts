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

// 화살 — 보우맨 톤: 빠른 화살 + 먼 표적, 각도/파워는 알지만 정확한 위치는 감으로.
export const ARROW_SPEED_MAX = 1600   // px/s — far 표적까지 도달 가능
export const ARROW_GRAVITY   = 600    // px/s² — 약한 중력 (포물선 더 길게)
export const ARROW_LIFETIME  = 2.8    // s — far 표적 도달 시간 + 여유
export const ARROW_LENGTH    = 48
// 월드 경계 — TARGET_AREA_RIGHT(1700) 너머까지 + 카메라 follow 여유
export const ARROW_BOUND_X_MAX = 960 * 2.5
export const ARROW_BOUND_Y_MAX = 540 * 2.0

// bg가 world 좌표에 그려질 너비 — 활(130) ~ 표적 우측(1700) + 여유 커버.

// 표적 — 캔버스 너머까지 멀리. bg가 world 좌표에 그려지므로 카메라가 우측 panning 시 bg도 따라감.
// 활(130) → 표적(900~1700). 활쏘기 cinematic의 핵심 거리감.
export const TARGET_AREA_LEFT  = 900
export const TARGET_AREA_RIGHT = 1700
export const TARGET_AREA_TOP   = 80
export const TARGET_AREA_BOT   = 440
export const TARGET_RADIUS_MIN = 32
export const TARGET_RADIUS_MAX = 60
export const TARGET_LIFETIME_MIN_S = 3.0
export const TARGET_LIFETIME_MAX_S = 5.0
// 평면 옆모습 — 표적은 vertical ellipse + 중앙 반구. 충돌도 ellipse로.
export const TARGET_RX_RATIO = 0.55         // ellipse rx = r × 이 비율 (옆면이라 X 얇음)
// 표적이 정면을 보지 않도록 tilt — 시드별 표적마다 ±이 값 안에서 랜덤 회전.
// 0.3 rad ≈ 17°. 너무 크면 정면(zero rx) 같아짐.
export const TARGET_TILT_MAX = 0.3
// 2섹터 점수 — 기본 점수 격차 + 콤보 multiplier로 체감 강화.
export const BULL_RATIO  = 0.5              // 정규화 거리 ≤ 0.5 = bull
export const SCORE_BULL  = 10               // 정중앙
export const SCORE_OUTER = 3                // 외각 (round 영향 줄이려 ≥3)
// 명중 후 표적/화살 잔상 표시 시간 (cinematic)
export const HIT_TARGET_VISUAL_MS = 600
// 표적 despawn 직전 깜박이는 시간 — 타이밍 노리고 맞출 수 있게 시각 신호.
export const TARGET_BLINK_LEAD_MS = 800
// 표적 그래픽용 (옛 양궁 ring). RING_COLORS 호환 위해 둠.
export const TARGET_RING_COUNT = 10

// spawn
// 동시에 화면에 떠있는 표적 최대치 (랜덤 1~MAX). spawn 간격은 시드로 결정.
export const TARGET_MAX_CONCURRENT = 4
export const TARGET_SPAWN_INTERVAL_MIN_S = 0.6
export const TARGET_SPAWN_INTERVAL_MAX_S = 1.4

// 표적 이동 — 동적 (좌우 swing)
export const TARGET_MOVE_AMPLITUDE = 60     // px (중심 기준 ±)
export const TARGET_MOVE_PERIOD_MIN_S = 1.6
export const TARGET_MOVE_PERIOD_MAX_S = 3.2

// (DEPRECATED) 양궁 ring 점수 — 옆모습 평면 환경에 맞지 않아 2섹터로 전환.
// 호환성 위해 export는 유지.
export function ringScore(ringIndex: number): number {
  return Math.max(1, 10 - ringIndex)
}

// 2섹터 점수 — distNorm = 명중점에서 표적 중심까지 거리 / 표적 반지름 (0~1).
export function sectorScore(distNorm: number): { score: number; bull: boolean } {
  const bull = distNorm <= BULL_RATIO
  return { score: bull ? SCORE_BULL : SCORE_OUTER, bull }
}

// 콤보 multiplier (연속 명중) — 콤보 1당 +15%, 콤보 8에서 cap 도달 → 빠른 체감.
export const COMBO_MULTIPLIER_STEP = 0.15
export const COMBO_MULTIPLIER_CAP  = 2.0

// 라운드 길이
export const ROUND_DURATION_MS = 60_000

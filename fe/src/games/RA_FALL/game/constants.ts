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

// world 너비 — TARGET_AREA_RIGHT(1500) + 여유. bg는 자연 비율(1350)로 그리고,
// 1350~1600 영역은 dusk navy 베이스로 fill됨. 카메라는 이 너비 안에서 panning.

// 표적 — 캔버스 너머까지 멀리. bg가 world 좌표에 그려지므로 카메라가 우측 panning 시 bg도 따라감.
// 활(130) → 표적(900~1700). 활쏘기 cinematic의 핵심 거리감.
// 표적 영역 — bg natural(1350)을 살짝 넘어 1500까지. bg 너머는 dusk navy로 fill되어
// 자연스러운 연속처럼 보임 (bg는 stretch X, 자연 비율 유지).
export const TARGET_AREA_LEFT  = 750
export const TARGET_AREA_RIGHT = 1500
// (호환) — 실제로는 TARGET_SPECS[kind].cyMin/cyMax 사용. 여기 값은 평균.
export const TARGET_AREA_TOP   = 60
export const TARGET_AREA_BOT   = 400
// 에셋 깨짐 방지 — 정상 비율(1.0=full circle)로 그림. 회전(tilt)도 제거.
export const TARGET_RX_RATIO = 1.0
export const TARGET_TILT_MAX = 0
// 2섹터 — fallback 그래픽용 (실제 점수는 kind별)
export const BULL_RATIO  = 0.5

// ── 3종 표적 시스템 — 크기/위치/이동으로 난이도, 점수/콤보 kind별 단일값 ──
// Sun (라, 50%): 작아짐 + 정적(swing X) + 좁은 cy 범위(상단 고정) — 일관된 기본 표적
// Moon (달, 35%): 중간 크기 + 큰 swing + 넓은 cy
// Star (별, 15%): 가장 작음 + 약한 swing + 넓은 cy (희귀 보상)
export type TargetKind = 'sun' | 'moon' | 'star'

export interface TargetSpec {
  weight: number          // 누적 확률 cutoff (0~1)
  rMin: number; rMax: number
  cyMin: number; cyMax: number  // y 범위 — kind별 다름
  lifetimeMinMs: number; lifetimeMaxMs: number
  score: number           // 명중 시 단일 점수
  comboGain: number       // 명중 시 콤보 증가량
  swingFactor: number     // moveAmp 곱 (0=고정)
}

// lifetime 999_999 = 사실상 무한 (despawnAt = min(라운드끝, ...) 으로 라운드 끝까지 유지).
const PERSISTENT_LIFETIME_MS = 999_999

export const TARGET_SPECS: Record<TargetKind, TargetSpec> = {
  // sun — 25% / 작음 (40-56) / cy 고정(110-180) / swing X / **영구 표적 (맞을 때까지 유지)**
  sun:  { weight: 0.25, rMin: 40, rMax: 56, cyMin: 110, cyMax: 180, lifetimeMinMs: PERSISTENT_LIFETIME_MS, lifetimeMaxMs: PERSISTENT_LIFETIME_MS, score: 10, comboGain: 1, swingFactor: 0 },
  // moon — 50% / 중간 (28-38) / cy 넓게 / swing 큼
  moon: { weight: 0.50, rMin: 28, rMax: 38, cyMin: 80,  cyMax: 320, lifetimeMinMs: 2000, lifetimeMaxMs: 3500, score: 20, comboGain: 2, swingFactor: 1.2 },
  // star — 25% / 작음 (14-20) / cy 가장 넓음 / 약한 swing
  star: { weight: 0.25, rMin: 14, rMax: 20, cyMin: 60,  cyMax: 400, lifetimeMinMs: 1500, lifetimeMaxMs: 2500, score: 50, comboGain: 3, swingFactor: 0.6 },
}

// 가중치 누적 → 무작위 kind 선택 (FEVER 페이즈 등 랜덤 spawn용)
export function pickTargetKind(rngValue: number): TargetKind {
  let acc = 0
  for (const k of Object.keys(TARGET_SPECS) as TargetKind[]) {
    acc += TARGET_SPECS[k].weight
    if (rngValue <= acc) return k
  }
  return 'sun'
}

// ── Phase 시스템 — 60s 라운드를 4개 페이즈로 분할 ──
// Phase 1 (0~18s):    SUN  — 큰 정적 표적 적응 단계
// Phase 2 (18~36s):   MOON — 중간 + swing 큰 도전
// Phase 3 (36~50s):   STAR — 작고 희귀, 고득점 기회
// Phase 4 (50~60s):   FEVER — 활 근처 random 표적, 빠른 연사
export type GamePhase = 'sun' | 'moon' | 'star' | 'fever'
export interface PhaseDef {
  startMs: number
  endMs: number
  phase: GamePhase
  kind: TargetKind | 'random'   // random = 가중치로 뽑음 (fever용)
  label: string
  color: string
}

export const PHASES: PhaseDef[] = [
  { startMs: 0,     endMs: 18000, phase: 'sun',   kind: 'sun',    label: 'SUN PHASE',   color: '#ffd86b' },
  { startMs: 18000, endMs: 36000, phase: 'moon',  kind: 'moon',   label: 'MOON PHASE',  color: '#e0e8f0' },
  { startMs: 36000, endMs: 50000, phase: 'star',  kind: 'star',   label: 'STAR PHASE',  color: '#7090d0' },
  { startMs: 50000, endMs: 60000, phase: 'fever', kind: 'random', label: '★ FEVER ★',   color: '#ff6e4a' },
]

export function phaseAt(elapsedMs: number): PhaseDef {
  for (const p of PHASES) {
    if (elapsedMs >= p.startMs && elapsedMs < p.endMs) return p
  }
  return PHASES[PHASES.length - 1]
}

// FEVER 페이즈에서 표적이 spawn될 cx 범위 — 활(BOW_X=130) 근처.
export const FEVER_SPAWN_CX_MIN = 280
export const FEVER_SPAWN_CX_MAX = 620

// 호환성 — 옛 import. 더 이상 직접 사용 X (TARGET_SPECS 통해 access).
export const TARGET_RADIUS_MIN = 12
export const TARGET_RADIUS_MAX = 72
export const TARGET_LIFETIME_MIN_S = 1.5
export const TARGET_LIFETIME_MAX_S = 5.0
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

// 표적 명중 점수 — kind별 단일 점수 + combo gain. distNorm(hitbox 위치) 무시.
// 명중하면 종류별 정해진 점수 + combo 증가량.
export function targetHitReward(kind: TargetKind): { score: number; comboGain: number } {
  const spec = TARGET_SPECS[kind]
  return { score: spec.score, comboGain: spec.comboGain }
}

// 콤보 multiplier (연속 명중) — 콤보 1당 +15%, 콤보 8에서 cap 도달 → 빠른 체감.
export const COMBO_MULTIPLIER_STEP = 0.15
export const COMBO_MULTIPLIER_CAP  = 2.0

// 라운드 길이
export const ROUND_DURATION_MS = 60_000

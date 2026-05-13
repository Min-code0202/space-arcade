// ── 캔버스 ──────────────────────────────────────────
export const CANVAS = {
  W: 960,
  H: 540,
  FLOOR_Y: 480,
  CEIL_Y:  60,
  PLAYER_X: 120,
};

// ── 에셋 크기 & 히트박스 ────────────────────────────
export const ASSET = {
  // HIT_W/HIT_H: 44→36 (히트박스 축소 — 더 공정한 판정)
  PLAYER:  { W: 56, H: 56, HIT_W: 36, HIT_H: 36 },
  SPIKE:   { W: 56, H: 56, HIT_W: 26, HIT_H: 38 },
  BLOCK:   { W: 56, H: 44, HIT_W: 54, HIT_H: 44 },
  COIN:    { W: 32, H: 32, HIT_W: 28, HIT_H: 28 },
  PIPE:    { W: 48, CAP_H: 24 },
  FINISH:  { W: 12, H: 420, HIT_W: 6, HIT_H: 420 },

  FIREBALL:        { W: 40, H: 40, HIT_W: 28, HIT_H: 28 },
  LAVA_PIT:        { H: 60 },
  // axe: CHAIN_H 335 → 도끼 hitbox bottom=433, 지상 플레이어(hitbox top≈427)와 충돌 ✓
  // 새 물리: 점프 정점(hitbox top≈306)에서 axe hitbox top(401)보다 높아 회피 ✓
  SWINGING_AXE:    { W: 44, H: 44, HIT_W: 32, HIT_H: 32, CHAIN_H: 335, AMP: 70, PERIOD: 1.4 },
  // pillar: y=CEIL_Y, h=420 — 전체 playable area 덮음. 서있어도 충돌
  // PERIOD 1.8s / DUTY 0.74 → 안전창 0.47s (4.7배 여유)
  // 안전창 진입 0.45s 전부터 알파 페이드 경고 → 타이밍 학습 가능하면서도 타이밍 압박 유지
  GHOST_PILLAR:    { W: 48, H: 420, HIT_W: 40, HIT_H: 420, PERIOD: 1.8, DUTY: 0.74 },
  // platform: 실제 수직 왕복 (피드백 #7 — "발판이 안 움직여 일반 블록과 구분 안됨")
  // AMP_Y=18, PERIOD=2.4s → ±18px 느리게 부유. 플레이어 점프 타이밍과 같은 스케일.
  MOVING_PLATFORM: { W: 112, H: 16, HIT_W: 110, HIT_H: 16, Y: 420, AMP_Y: 18, PERIOD: 2.4 },
  ORB:             { W: 36, H: 36, HIT_W: 32, HIT_H: 32 },
};

// ── 물리 상수 (960×540 기준 튜닝값) ─────────────────
// 피드백 v4 #2: 중력이 너무 쌔졌다 → 원본(3500) 과 4000 의 중간값으로
// GRAVITY 3750, JUMP_FORCE -935 → MAX_H ≈ 116.6px, AIR_TIME ≈ 0.499s
// 중간 타이트함: 타이밍 메리트 유지하면서도 연속 실수 허용폭 회복
export const PHYS = {
  GRAVITY:        3750,
  JUMP_FORCE:     -935,
  MAX_FALL:       1700,

  GRAVITY_FLIP:   -3750,
  JUMP_FLIP:       935,
  MAX_RISE:       -1700,

  // FLIGHT: 토글식 — 방향만 반전, 속도는 상수
  FLIGHT_SPEED:    220,     // px/s (절댓값)
};

// 점프 물리 파생 수치 (MapGenerator 가 직접 읽어 쓰므로 단일 소스)
export const JUMP = {
  AIR_TIME: 2 * Math.abs(PHYS.JUMP_FORCE) / PHYS.GRAVITY,                 // ≈ 0.526s
  MAX_H:    (PHYS.JUMP_FORCE * PHYS.JUMP_FORCE) / (2 * PHYS.GRAVITY),     // ≈ 121px
};

// ── 난이도 함수 경계값 ───────────────────────────────
// 피드백 v4 #3: 전체적으로 살짝 쉬워졌다 → 시작점만 소폭 상향 (커브는 유지)
// ramp 은 MapGenerator 에서 easeInOutCubic(t) — 60초 동안 점진 상승
export const DIFF = {
  SPEED_MIN:  400,   // px/s — 380 → 400 (초반 미세 상향)
  SPEED_MAX:  520,   // 510 → 520 — EXTREME × 1.40 = 728 px/s
  IPS_MIN:    3.0,   // 2.8 → 3.0 (초반 밀도 상향)
  IPS_MAX:    4.3,   // 4.2 → 4.3
  GAP_MIN:    85,
  DURATION:   60000, // ms
};

// ── 페이즈 팔레트 (단일 소스 — Renderer / ParticleSystem / HUD / GameEngine 공유) ──
export const PHASE = {
  NORMAL: {
    key:          '#c8952a',
    bg:           '#1c1408',
    aura:         'rgba(90,55,10,0.55)',
    floorGlow:    'rgba(200,130,40,0.6)',
    trailRgb:     '220,150,60',
    bgTint:       null,
    gateColor:    '#c8952a',
    gateFlashRgb: '180,120,30',
    vignetteEdge: 'rgba(10,6,2,0.65)',
    ambient: { colors: ['#c8952a', '#e09030', '#f0c060'], vy: -35, spread: 20 },
  },
  FLIGHT: {
    key:          '#8ab8d4',
    bg:           '#0e1418',
    aura:         'rgba(20,40,60,0.5)',
    floorGlow:    'rgba(90,130,165,0.60)',
    trailRgb:     '110,170,210',
    bgTint:       'rgba(20,40,70,0.15)',
    gateColor:    '#8ab8d4',
    gateFlashRgb: '100,160,200',
    vignetteEdge: 'rgba(4,8,14,0.6)',
    ambient: { colors: ['#8ab8d4', '#b0d4e8', '#5c90b0'], vy: -50, spread: 30 },
  },
  FLIP: {
    key:          '#a060e0',
    bg:           '#100818',
    aura:         'rgba(55,15,90,0.5)',
    floorGlow:    'rgba(130,55,200,0.55)',
    trailRgb:     '170,80,230',
    bgTint:       'rgba(70,10,130,0.12)',
    gateColor:    '#a060e0',
    gateFlashRgb: '140,70,210',
    vignetteEdge: 'rgba(6,2,10,0.6)',
    ambient: { colors: ['#8040c0', '#b070f0', '#60309a'], vy: 28, spread: 20 },
  },
  EXTREME: {
    key:          '#aa2010',
    bg:           '#180606',
    aura:         'rgba(100,12,5,0.55)',
    floorGlow:    'rgba(180,40,10,0.65)',
    trailRgb:     '220,60,20',
    bgTint:       null,                  // bg_extreme.jpg 전용 배경 사용 — 이중 tint 제거
    gateColor:    '#aa2010',
    gateFlashRgb: '180,30,10',
    vignetteEdge: 'rgba(14,2,2,0.65)',
    ambient: { colors: ['#c03010', '#e06000', '#c08000'], vy: -42, spread: 38 },
  },
};

// ── 점수 ────────────────────────────────────────────
export const SCORE = {
  COIN_BASE:         100,
  INVINCIBLE_DURATION: 1.0,
  BLINK_INTERVAL:    0.1,
};

// ── 종료 연출 ───────────────────────────────────────
export const FINISH = {
  EXIT_DURATION:     1.8,
  EXIT_SPEED_BONUS:  140,
  RESULT_DELAY:      1.5,  // _finish 후 onFinish 콜백까지 — VictoryBanner의 victoryScale 1.0s 애니 직후 FinalRanking으로 자연 전환
};

// ── 콤보 마일스톤 (super-hexa 와 동일 패턴) ─────────
// combo 가 threshold 에 도달하는 순간 1회성 bonus. 시드 동일 유지되도록 순수 조건 기반.
export const COMBO_MILESTONES = [
  { combo: 10, bonus:  500, label: '×10 CHAIN'   },
  { combo: 25, bonus: 1500, label: '×25 STREAK'  },
  { combo: 50, bonus: 5000, label: '×50 PERFECT' },
];

// ── 페이즈 퍼펙트 보너스 ─────────────────────────────
// 해당 페이즈 동안 miss 0 으로 다음 페이즈 진입 시 지급
// NORMAL 은 워밍업이라 작게, EXTREME 이 가장 큰 보상
export const PHASE_CLEAR_BONUS = {
  NORMAL:  1000,
  FLIGHT:  1500,
  FLIP:    2000,
  EXTREME: 3000,
};

// ── 시작 카운트다운 ─────────────────────────────────
// 6.0s / 1.5s — HEXA/PLAGUE/RA_FALL 등 다른 게임들과 통일.
// 이전 3.0s는 사용자 피드백에서 "너무 빨리 시작" → 가이드 읽을 시간 부족.
export const COUNTDOWN = {
  DURATION:   6.0,   // 3 → 2 → 1 → GO 총 시간(s)
  STEP:       1.5,   // 각 숫자 노출 시간
};

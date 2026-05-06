// ── 캔버스 ──────────────────────────────────────────
export const CANVAS = {
  W: 960,
  H: 540,
  CX: 480,
  CY: 270,
};

// ── 플레이어 ────────────────────────────────────────
export const PLAYER = {
  R:          72,
  SIZE:       10,
  HITBOX:     6,
  TRAIL_LEN:  16,
  TRAIL_DT:   0.018,
};

// ── 벽 ──────────────────────────────────────────────
export const WALL = {
  SPAWN_R:    440,
  DESPAWN_R:  40,
  THICKNESS:  14,
};

// ── 중심 폴리곤 ─────────────────────────────────────
export const CORE = {
  R:          54,
  OUTLINE:    3,
};

// ── 게임 시간 ───────────────────────────────────────
// EDM(피날레) 페이즈를 12s → 24s로 늘려 총 72s. 클라이맥스 호흡 시간 확보.
export const DIFF = {
  DURATION:   72000,        // 72s (JAZZ 12 + CLASSICAL 12 + HIPHOP 12 + ROCK 12 + EDM 24)
};

// ── 페이즈 타임라인 + 난이도 파라미터 ──────────────
// 컨셉: Music Era Tour (우주복 오리너구리가 시대별 음악 무대를 차원 이동)
// Jazz → Classical → Hiphop → Rock → EDM (5단계)
// 도형 진행: 4 → 5 → 6 → 7 → ∞
// 팔레트: 따뜻한 실내 → 밝은 격식 → 거리 믹스 → 불꽃 메탈 → 차가운 네온
export const PHASE = {
  // 피드백 v5 #3: "간격보다 오는게 중요" — wallInterval +25% (판정 여유),
  //             wallSpeed/gapWidth 유지, 억까 패턴 확률 전반 완화
  JAZZ: {
    key:         '#e8b648',              // warm gold
    bg:          '#0a0e1a',              // deep midnight navy
    aura:        'rgba(90,65,20,0.55)',
    vignetteEdge:'rgba(4,6,12,0.70)',
    wallColor:   '#f0c868',
    wallGlow:    'rgba(240,200,120,0.40)',
    coreColor:   '#e8b648',
    trailRgb:    '240,200,120',
    ambient:     { colors: ['#e8b648', '#c08838', '#f4d888'], drift: 10 },
    n:           4,
    rotSpeed:    8.0,                    // 워밍업이지만 손맛 있게
    wallSpeed:   270,
    wallInterval:1.00,                   // BGM 미로드 시 fallback (1.18 → 1.00 너무 쉬웠음)
    beatsPerWall:1.5,                    // BGM 동기화: 선택 트랙 BPM × 이 값 = 실제 spawn 간격(s)
    gapWidth:    Math.PI / 2,
    camRotDir:   1,
    camSpdMul:   1,
  },
  CLASSICAL: {
    key:         '#f0e0a8',              // ivory with gold tint
    bg:          '#14101a',              // dark velvet warm
    aura:        'rgba(120,90,40,0.55)',
    vignetteEdge:'rgba(10,6,10,0.72)',
    wallColor:   '#ecd898',
    wallGlow:    'rgba(232,216,152,0.42)',
    coreColor:   '#f0e0a8',
    trailRgb:    '240,224,168',
    ambient:     { colors: ['#f0e0a8', '#c8a040', '#a03050', '#ffffff'], drift: 12 },
    n:           5,
    rotSpeed:    8.4,
    wallSpeed:   305,
    wallInterval:0.92,
    beatsPerWall:2.0,                    // 클래식: half note breath
    gapWidth:    (2 * Math.PI) / 5,
    camRotDir:   1,                      // 방향 통일 — 페이즈 전환 시 방향 반전 stutter 제거
    camSpdMul:   1,
  },
  HIPHOP: {
    key:         '#ff9030',              // vivid orange (graffiti)
    bg:          '#0f0f12',              // dark concrete
    aura:        'rgba(110,60,20,0.52)',
    vignetteEdge:'rgba(6,6,8,0.70)',
    wallColor:   '#ffa048',
    wallGlow:    'rgba(255,160,72,0.42)',
    coreColor:   '#ff9030',
    trailRgb:    '255,170,88',
    ambient:     { colors: ['#ff9030', '#48c080', '#8040d0', '#e8e0c8'], drift: 16 },
    n:           6,
    rotSpeed:    8.7,
    wallSpeed:   320,
    wallInterval:0.88,
    beatsPerWall:1.5,                    // 힙합: 보ombap 그루브
    gapWidth:    Math.PI / 3,
    camRotDir:   1,
    camSpdMul:   1.1,
  },
  ROCK: {
    key:         '#e64040',              // fiery crimson
    bg:          '#180808',              // charred black-red
    aura:        'rgba(140,28,20,0.55)',
    vignetteEdge:'rgba(8,2,2,0.72)',
    wallColor:   '#ff5850',
    wallGlow:    'rgba(255,88,80,0.45)',
    coreColor:   '#ff5850',
    trailRgb:    '255,120,90',
    ambient:     { colors: ['#e64040', '#c0c0c0', '#ff9020', '#ffffff'], drift: 20 },
    n:           7,
    rotSpeed:    9.0,
    wallSpeed:   340,
    wallInterval:0.80,
    beatsPerWall:1.5,                    // 록: 드라이빙 펄스 (1.0으로 낮추면 더 격렬)
    gapWidth:    (2 * Math.PI) / 7,
    camRotDir:   1,                      // 방향 통일 — 페이즈 전환 시 방향 반전 stutter 제거
    camSpdMul:   1.3,
  },
  EDM: {
    key:         '#ff40c0',              // hot magenta
    bg:          '#080208',
    aura:        'rgba(140,40,160,0.55)',
    vignetteEdge:'rgba(4,2,6,0.72)',
    wallColor:   '#ff60d8',
    wallGlow:    'rgba(255,96,216,0.45)',
    coreColor:   '#ff40c0',
    trailRgb:    '255,255,255',           // 흰 트레일 = 스트로브
    ambient:     { colors: ['#ff40a0', '#40c0ff', '#ffff80', '#ffffff'], drift: 24 },
    n:           Infinity,
    rotSpeed:    9.3,
    wallSpeed:   355,
    wallInterval:0.78,
    beatsPerWall:1.5,                    // EDM: 4-on-the-floor (1.0으로 낮추면 풀 펌핑)
    gapWidth:    (Math.PI / 3.6),         // 50° — EDM 원형이라 방향 찾기 어려움 → gap 더 넓게
    multiGapChance: 0.08,                 // v5 0.12 → 0.08 (이중 gap 혼란 추가 완화)
    camRotDir:   1,
    camSpdMul:   1.3,                     // v5 1.5 → 1.3 (카메라 회전 감속)
  },
};

// 5페이즈 타임라인 — 앞 4단계 12초씩, EDM(피날레) 24초 (총 72s)
export const PHASE_TIMELINE = [
  { name: 'JAZZ',      start: 0,     end: 12000 },
  { name: 'CLASSICAL', start: 12000, end: 24000 },
  { name: 'HIPHOP',    start: 24000, end: 36000 },
  { name: 'ROCK',      start: 36000, end: 48000 },
  { name: 'EDM',       start: 48000, end: 72000 },
];

// ── 카운트다운 ──────────────────────────────────────
// 튜토리얼 가이드 읽을 시간 확보 — 각 숫자 1.5s × 4단계 = 6s
export const COUNTDOWN = {
  DURATION: 6.0,
  STEP:     1.5,
};

// ── 종료 연출 ───────────────────────────────────────
// RESULT_DELAY: _finish 후 onFinish 콜백까지 지연 (s)
// 게임 화면에 victoryActive=true 배너(약 1.4s)를 잠깐 보여준 뒤 FinalResultBoard로 전환.
// FinalResultBoard 자체가 7초 hold하므로 여기서 또 7초를 기다리면 총 14s+ 지연 → 너무 김.
// 배너만 보여주는 짧은 시간으로 단축 (BE GAME_INTERMEDIATE_RANK 흐름과 정합).
export const FINISH = {
  RESULT_DELAY: 2.0,
};

// ── 점수 ────────────────────────────────────────────
export const SCORE = {
  PASS_POINTS:       100,
  CLOSE_CALL_BONUS:  150,
  CLOSE_CALL_COMBO:  2,
  INVINCIBLE_DUR:    1.0,
  BLINK_INTERVAL:    0.1,
};

// ── 콤보 마일스톤 ──────────────────────────────────
export const COMBO_MILESTONES = [
  { combo: 10, bonus: 500,  label: '×10 CHAIN'   },
  { combo: 25, bonus: 1500, label: '×25 STREAK'  },
  { combo: 50, bonus: 5000, label: '×50 PERFECT' },
];

// ── 페이즈 전환 경고 ───────────────────────────────
export const PHASE_WARNING_MS = 800;

// close-call 판정 기준
export const CLOSE_CALL_EDGE = 0.65;

// ── Closing gap 스펙 ───────────────────────────────
export const CLOSING_GAP = {
  START_MUL: 1.35,
  END_MUL:   0.60,
};

// ── Jazz Swing gap 스펙 ────────────────────────────
// gap center 가 sin(freq * t + phase) * amp 로 좌우 스윙 (재즈 improv)
// 피드백 #1: 울컥거림 원인 — amp/chance 축소
export const SWING = {
  AMP_MIN: 0.05,                          // rad (~2.9°)
  AMP_MAX: 0.10,                          // rad (~5.7°)
  FREQ_MIN: 1.8,                          // rad/s (period ~3.5s)
  FREQ_MAX: 2.6,                          // rad/s (period ~2.4s)
  CHANCE:   0.40,                         // breather 이후 jazz 벽 40% 스윙
};

// ── Hiphop syncopation 패턴 ────────────────────────
// 피드백: "Classical→Hiphop 너무 급격" — 차이 더 축소
// boom - bap - bap 리듬. 평균 ≈ 1.0 × wallInterval. 변동폭 작음
export const HIPHOP_SYNCOPATION = [1.15, 0.925, 0.925];

// ── Rock thrash double 스펙 ────────────────────────
// 피드백 v5 #3: 억까 방지 — 확률 15→8%, 간격 300→360ms
export const ROCK_THRASH = {
  CHANCE:   0.08,
  THRASH_MS: 360,
  POST_MUL: 0.95,
};

// ── 벽 텔레그래프 (C1) ──────────────────────────────
// 벽 spawn 전 350ms 동안 SPAWN_R 바깥에 예고 실루엣.
// 플레이어가 "곧 어디에서 올지" 미리 준비. "억까" 체감↓
export const TELEGRAPH = {
  LEAD_MS:   350,
  OFFSET:    24,             // SPAWN_R + OFFSET 바깥 링
  THICKNESS: 4,
};

// ── 대시 (B1) ───────────────────────────────────────
// Space 탭 → 가장 가까운 gap center 로 스냅. 쿨다운 중 사용 불가.
// MIN_ANGLE: 대시로 점프하는 최소 각거리 — 이보다 작으면 이미 정렬 상태라 스냅 의미 없음
export const DASH = {
  COOLDOWN:   2.8,          // s
  MIN_ANGLE:  0.06,         // rad (~3.4°)
};

// ── 가속 modifier (B2) ──────────────────────────────
// Shift 홀드 시 rotSpeed * BOOST_MUL
export const BOOST = {
  MUL: 1.55,
};

// ── 페이즈 클리어 보너스 (D1) ───────────────────────
// 각 페이즈 미스 0 클리어 시 즉시 지급 + 팝업
// Jazz 는 워밍업이라 작게, EDM 이 가장 크게
export const PHASE_CLEAR_BONUS = {
  JAZZ:      1000,
  CLASSICAL: 1500,
  HIPHOP:    2000,
  ROCK:      3000,
  EDM:       5000,
};

// ── 페이즈 전환 보너스 웨이브 (D2) ───────────────────
// 전환 순간 1s 무적 + 빠른 벽 3개 연속 (close-call 기회 집중)
export const TRANSITION_WAVE = {
  INVULN_MS:  1000,
  WALL_COUNT: 3,
  INTERVAL_MS: 280,
  GAP_MUL:    1.25,         // gap 여유 폭 — close-call 공간 확보
};

// ── EDM Drop zone 스펙 ─────────────────────────────
// 페이즈 진행 ~55% 지점에 silence 후 burst. 1회만 발동.
// 피드백 v5 #3: 억까 방지 — burst 4개, 간격 여유 확대
export const EDM_DROP = {
  AT_FRAC:    0.55,
  SILENCE_MS: 1500,
  BURST_N:    4,
  BURST_MS:   440,
};

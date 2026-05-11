// ─────────────────────────────────────────────────────────────────────────────
// FROG_HOP 상수 (수영 모델).
// 캐릭터: 수영(자동 row 전진 토글) + 좌/우 hold로 col 부드러운 이동.
// 발판 착지 시 일시 정지(돌 무제한, 연꽃 5초 fade-out).
// ─────────────────────────────────────────────────────────────────────────────

// 디자인 캔버스 (다른 게임과 동일한 1280x720 기준).
export const DESIGN_W = 1280;
export const DESIGN_H = 720;

// ── 게임 격자 ────────────────────────────────────────────────────────────────
// 좌우 무한 확장 컨셉. COLS는 wrap이 일어나도 거의 인지 안 되는 큰 수.
// 카메라가 캐릭터 col을 추적해 양옆이 무한처럼 보임.
// 50초간 좌/우 hold(=3 col/s) 최대 ±150 col → COLS=200이면 0.75바퀴 wrap (거의 인지 X).
export const COLS = 200;
export const START_COL = Math.floor(COLS / 2); // 100
export const START_ROW = 0;
// 발판 spacing — lotus 한 줄에 정수 col 간격으로 분포 (정수 grid → 사용자가 col 사이를 피해 진행).
// spacing 11 = 한 화면(8 col) 안에 lotus 약 0.7개. 줄어 sparse → 악어 활동 region 넓어짐.
export const TILE_SPACING_COL = 11;
// stone 분포 평균 spacing — 작을수록 많음. 10이면 row 평균 20개(200/10).
export const STONE_SPACING_COL = 10;
// 악어 spacing — 작을수록 빽빽, 클수록 사이 틈 커짐.
// spacing 7 = 한 화면(8 col)에 약 1.1마리, 악어 사이 6 col 틈 → 캐릭터가 지나갈 수 있음.
export const CROC_SPACING_COL = 7;

// ── 좌표 변환 ────────────────────────────────────────────────────────────────
// 탑다운 정렬 (SKEW_X=0). row+1 = 화면 위, col+1 = 화면 오른쪽.
// 9 col x TILE_W = 1260, 1280 캔버스에 거의 꽉. 카메라 col은 가운데(START_COL) 고정.
// 한 칸 사이즈 — col 방향 좁혀 좌우 점프 거리 부담 ↓.
// 1280 / 125 ≈ 10 col 보임, 720 / 95 ≈ 7.5 row 보임.
export const TILE_W = 125;
export const TILE_H = 95;
export const SKEW_X = 0;

// 캐릭터/발판 충돌 판정 — col 단위. lotus sprite 폭(0.95) + 캐릭터(0.78) 가장자리
// 닿는 거리 ≈ 0.86. hit range를 0.55로 좁혀 sprite와 시각상 닿을 때만 안전 판정.
export const TILE_HIT_RANGE = 0.55;
// 악어 충돌 판정 — frog 몸이 악어 sprite 안으로 살짝 겹쳤을 때 죽음.
// 1.2는 sprite 안 보이는 padding까지 잡아 너무 관대, 0.7은 sprite 깊이 들어와야 죽어 너무 빡셈.
// 0.9 = frog edge(0.475) + 약 0.4 = 악어 sprite 내부로 0.4 col 들어왔을 때 사망.
export const CROC_HIT_RANGE = 0.85;
// 자동 착지 row 거리 — 수영 중 row가 발판 row와 이만큼 가까우면 발판 위로 자동 snap.
export const LANDING_ROW_RANGE = 0.35;

// 카메라 — 캐릭터를 화면 정중앙이 아니라 약간 아래쪽(65%)에 두어 앞으로 갈 영역을 더 많이 보임.
export const CAMERA_CX = DESIGN_W / 2;
export const CAMERA_CY = DESIGN_H * 0.7;

export const VISIBLE_ROWS = 14;

// ── 페이즈 (각 페이즈 ms) ────────────────────────────────────────────────────
export const INFO_MS = 5_000;
export const READY_MS = 3_000;
export const PLAY_MS = 60_000;
export const RESULT_MS = 7_000;

// ── 점수 ────────────────────────────────────────────────────────────────────
// 단순화 — 최고 도달 row × 10. 콤보 / 작은 잎 보너스 없음.
export const SCORE_PER_ROW = 10;

// ── 점프 (한 칸 이동) ───────────────────────────────────────────────────────
// keypress 1번 = 한 칸 이동. 점프 애니메이션 보간.
// 370ms — 4 frame sprite 시퀀스(2,4,5,7) frame당 ≈79ms. 더 빠른 반응감, 애니는 여전히 인지 가능.
export const JUMP_DURATION_MS = 370;
export const JUMP_ARC_HEIGHT_PX = 60;
export const INPUT_DEBOUNCE_MS = 80;

// ── 자동 카메라 스크롤 (Crossy Road) ────────────────────────────────────────
// 화면이 위로 자동 스크롤. 캐릭터가 카메라 뒤(아래)로 떨어지면 죽음.
// 0.0004 row/ms = 0.4 row/초 (60초에 24 row 기본). 개구리 점프 ≈2.17 row/초보다 5배 느림.
export const CAMERA_SCROLL_SPEED_BASE = 0.0004;
// 캐릭터 row가 cameraRow - DEATH_FALL_BEHIND 이하로 떨어지면 죽음.
// 화면 70% 위치(CAMERA_CY) + sprite 1 row 높이 → cameraRow - 3.3에서 sprite 머리까지 화면 밖.
// 그 시점 즉사하도록 3.4 (살짝 여유).
export const DEATH_FALL_BEHIND = 3.4;
// 캐릭터가 카메라 앞쪽(=화면 위)으로 이만큼 이상 가면 카메라가 그 row 따라감.
// 작을수록 카메라가 캐릭터를 빠르게 추적 → 캐릭터가 화면 위에서 점프하면 카메라가
// 즉시 따라가 빠르게 진행 가능.
export const CAMERA_FOLLOW_AHEAD = 1;

// 난이도 — 도달 row가 늘수록 카메라 스크롤이 빨라짐 (압박 ↑) + lotus/악어 흐름도 빨라짐.
export interface DifficultyTier {
  fromRow: number;
  cameraSpeedMult: number; // CAMERA_SCROLL_SPEED_BASE에 곱
  flowSpeed: number; // lotus col/ms
  crocRatio: number; // 0..1 줄에 악어 등장 비율
  crocSpeed: number; // 악어 col/ms (절대값)
  crocSpacingCol: number; // 한 row 내 악어 간 spacing(작을수록 빽빽)
}

// 개구리 최대 점프 속도 = 1 col / JUMP_DURATION_MS(460ms) ≈ 2.17 col/초.
// 속도 증가폭은 완만하게 — 사용자 좌절 방지. 대신 crocRatio + crocSpacingCol을
// 적극적으로 조정해 "위로 갈수록 악어 줄이 더 많고 한 줄 안에도 더 빽빽"하게 등장.
export const DIFFICULTY_TIERS: DifficultyTier[] = [
  {
    fromRow: 0,
    cameraSpeedMult: 1.0,
    flowSpeed: 0.0005,
    crocRatio: 0.78,
    crocSpeed: 0.0009,
    crocSpacingCol: 4,
  },
  {
    fromRow: 10,
    cameraSpeedMult: 1.1,
    flowSpeed: 0.00065,
    crocRatio: 0.88,
    crocSpeed: 0.00115,
    crocSpacingCol: 4,
  },
  {
    fromRow: 25,
    cameraSpeedMult: 1.25,
    flowSpeed: 0.00085,
    crocRatio: 0.95,
    crocSpeed: 0.00145,
    crocSpacingCol: 3,
  },
  {
    fromRow: 50,
    cameraSpeedMult: 1.4,
    flowSpeed: 0.0011,
    crocRatio: 1.0,
    crocSpeed: 0.00175,
    crocSpacingCol: 3,
  },
];

// ── 발판 ────────────────────────────────────────────────────────────────────
// 연꽃 위 머무는 최대 시간. 이 시간 동안 점점 alpha 감소. 시간 끝나면 가라앉음.
export const LOTUS_LAND_DURATION_MS = 1_000;
// 작은 잎 흐름 배수 (보너스 폐지로 점수 영향 없지만 시각적 차별성 유지).
export const SMALL_LOTUS_SPEED_MULT = 1.6;
export const SMALL_LOTUS_SCALE = 0.78;

// ── 사망/부활 ───────────────────────────────────────────────────────────────
export const DEATH_FADE_MS = 400;
export const RESPAWN_DELAY_MS = 1_000;

// ── 줄 종류 가중치 (mapGenerator 내부 — 균형 위해 보존) ────────────────────
export const ROW_WEIGHTS = {
  SAFE: 25,
  LOTUS: 35,
  CROC: 25,
  MIXED: 15,
} as const;
export const ROW_CLUSTER_PROB = 0.55;

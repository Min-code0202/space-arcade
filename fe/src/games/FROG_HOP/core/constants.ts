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
// spacing 9 = 한 화면(7 col) 안에 lotus 약 0.78개. sparse.
export const TILE_SPACING_COL = 9;
// 정적 줄(휴식) stone 분포 spacing.
export const STONE_SPACING_COL = 5;
// 악어 spacing — 작을수록 줄 위에 더 빽빽. spacing 4 = 한 화면(7 col)에 약 1.75마리.
export const CROC_SPACING_COL = 4;

// ── 좌표 변환 ────────────────────────────────────────────────────────────────
// 탑다운 정렬 (SKEW_X=0). row+1 = 화면 위, col+1 = 화면 오른쪽.
// 9 col x TILE_W = 1260, 1280 캔버스에 거의 꽉. 카메라 col은 가운데(START_COL) 고정.
// 한 칸 사이즈 — Crossy Road처럼 sprite를 크게. 화면(1280) 가로에 약 7 col 보임.
export const TILE_W = 180;
export const TILE_H = 110;
export const SKEW_X = 0;

// 캐릭터/발판 충돌 판정 — col 단위.
export const TILE_HIT_RANGE = 0.7;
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

// ── 수영 / 이동 속도 ────────────────────────────────────────────────────────
// ↑/↓/←/→ hold 시 부드러운 이동. 사용자가 좌우와 앞뒤 속도 차이를 느끼지 않게 동등하게.
// 4 row/초 = 0.004 row/ms — 50초 동안 사용자가 계속 누르면 최대 200 row 가능.
export const SWIM_SPEED_BASE = 0.004;
// 좌/우 hold 시 col 변화 속도 — 4 col/초 = 0.004 col/ms.
export const COL_MOVE_SPEED = 0.004;

// 난이도 — 도달 row가 늘수록 수영 속도 약간 빨라짐 (자연스러운 가속).
// 동시에 lotus/악어 흐름도 빨라짐.
export interface DifficultyTier {
  fromRow: number;
  swimSpeedMult: number; // SWIM_SPEED_BASE에 곱
  flowSpeed: number; // lotus col/ms
  crocRatio: number; // 0..1 줄에 악어 등장 비율
  crocSpeed: number; // 악어 col/ms (절대값)
}

export const DIFFICULTY_TIERS: DifficultyTier[] = [
  // flow/croc 속도 0.6~0.7배 (이전엔 너무 빨랐음). croc 비율 ↑ (사용자가 "악어 더 많게").
  { fromRow: 0, swimSpeedMult: 1.0, flowSpeed: 0.0005, crocRatio: 0.55, crocSpeed: 0.001 },
  { fromRow: 10, swimSpeedMult: 1.1, flowSpeed: 0.0009, crocRatio: 0.6, crocSpeed: 0.0017 },
  { fromRow: 25, swimSpeedMult: 1.2, flowSpeed: 0.0015, crocRatio: 0.65, crocSpeed: 0.0027 },
  { fromRow: 50, swimSpeedMult: 1.35, flowSpeed: 0.0025, crocRatio: 0.7, crocSpeed: 0.004 },
];

// ── 입력 ────────────────────────────────────────────────────────────────────
// ↑ 토글 디바운스 (실수 더블 토글 방지).
export const SWIM_TOGGLE_DEBOUNCE_MS = 150;

// ── 발판 ────────────────────────────────────────────────────────────────────
// 연꽃 위 머무는 최대 시간. 이 시간 동안 점점 alpha 감소. 시간 끝나면 가라앉음.
export const LOTUS_LAND_DURATION_MS = 3_000;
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

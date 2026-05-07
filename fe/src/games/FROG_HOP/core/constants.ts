// ─────────────────────────────────────────────────────────────────────────────
// FROG_HOP 상수
// 게임 좌표계 / 화면 좌표계 / 점수 / 페이즈 / 난이도 곡선
// ─────────────────────────────────────────────────────────────────────────────

// 디자인 캔버스 (다른 게임과 동일한 1280x720 기준).
// 게임 module은 16:9 컨테이너 안에서 transform: scale로 늘어남.
export const DESIGN_W = 1280;
export const DESIGN_H = 720;

// ── 게임 격자 ────────────────────────────────────────────────────────────────
export const COLS = 9; // col 0..8
export const START_COL = 4;
export const START_ROW = 0;

// ── 좌표 변환 ────────────────────────────────────────────────────────────────
// 게임좌표 (col, row) → 화면좌표 (sx, sy)
//   sx = col * TILE_W + row * SKEW_X
//   sy = -row * TILE_H            (row 증가 = 화면상 위로)
//
// TILE_W : 가로 한 칸 (col +1) 만큼의 X 이동.
// TILE_H : 세로 한 칸 (row +1) 만큼의 Y 이동 (화면상 위로).
// SKEW_X : row +1 시 추가되는 X shift.
//
// SKEW_X=0 — 격자 자체는 정북쪽 정렬: ↑ 키 = 화면상 정북 발판으로 점프.
// 사선 voxel "느낌"은 발판/캐릭터 스프라이트 디자인과 배경 띠 패턴이 담당.
// (SKEW_X>0이면 ↑ 키가 화면상 우상단으로 가서 사용자 직관과 어긋남.)
//
// 한 칸 사이즈 — 9 col x TILE_W = 1260, 화면 1280에 거의 꽉. 발판/캐릭터가 충분히 큼.
// 화면 세로 720 / TILE_H = 9 row 정도 보임 (카메라 중심 ±4~5 row).
export const TILE_W = 140;
export const TILE_H = 80;
export const SKEW_X = 0;

// 캐릭터/발판 충돌 판정 — col 단위. 0.5면 인접 col과 겹치는 경계, 1.0이면 완전 겹침.
// 너무 작으면 정확히 도착해야 안전 → 사용자가 빡빡함을 느낌.
export const TILE_HIT_RANGE = 0.7;

// 카메라 정책: 캐릭터를 항상 화면 중앙에 둔다.
// 화면 중앙(좌표): (DESIGN_W/2, DESIGN_H/2)
export const CAMERA_CX = DESIGN_W / 2;
export const CAMERA_CY = DESIGN_H / 2;

// 화면 한 프레임에 보일 row 개수 (대략) — 위/아래로 이만큼 미리 만들고 나머지는 폐기.
export const VISIBLE_ROWS = 14;

// 격자 밖 — col이 -1 또는 COLS+ 면 추락 (즉사).
// 흐름에 떠밀려 col 0 또는 col 8 "넘김" — col < 0 또는 col >= COLS

// ── 페이즈 (각 페이즈 ms) ────────────────────────────────────────────────────
export const INFO_MS = 5_000;
export const READY_MS = 3_000; // 카운트다운 3-2-1
export const PLAY_MS = 50_000;
export const RESULT_MS = 7_000;
// 총 65s. info → ready → play → result.

// ── 점수 ────────────────────────────────────────────────────────────────────
export const SCORE_FORWARD = 10; // row +1
export const SCORE_SMALL_LOTUS_BONUS = 5;

// 콤보 보너스 — 콤보 카운트가 N이 됐을 때 추가로 더해지는 점수.
// 1~4: 0, 5~9: +5, 10~14: +10, 15+: +15
export function comboBonus(combo: number): number {
  if (combo >= 15) return 15;
  if (combo >= 10) return 10;
  if (combo >= 5) return 5;
  return 0;
}

// 콤보 끊김: 좌/우/뒤 이동, 5초 idle, 사망
export const COMBO_IDLE_RESET_MS = 5_000;

// ── 입력 ────────────────────────────────────────────────────────────────────
export const INPUT_DEBOUNCE_MS = 80;
// 점프 한 번에 1칸 — 사용자가 frog_jump 9프레임 시퀀스를 인지할 수 있도록 충분히 길게.
export const JUMP_DURATION_MS = 250;

// ── 사망/부활 ───────────────────────────────────────────────────────────────
export const DEATH_FADE_MS = 400;
export const RESPAWN_DELAY_MS = 1_000;

// ── 점수 팝업 ───────────────────────────────────────────────────────────────
export const SCORE_POPUP_MS = 700;
export const COMBO_POPUP_MS = 500;

// ── 줄 타입 가중치 ──────────────────────────────────────────────────────────
// 안전(돌멩이) / 연꽃 / 악어 / 혼합. CROC 비율은 DIFFICULTY_TIERS.crocRatio가
// 덮어쓰므로 여기서는 SAFE/LOTUS/MIXED 비율만 의미가 있다.
//
// Crossy Road 분위기 — 잔디(SAFE)가 충분히 자주 나와 휴식 지점이 흩뿌려져 있고,
// 도로(CROC)도 빈번하게 등장한다. LOTUS는 메인 진행 발판.
export const ROW_WEIGHTS = {
  SAFE: 25,
  LOTUS: 35,
  CROC: 25, // (실제로는 difficulty.crocRatio가 우선)
  MIXED: 15,
} as const;

// 직전 row와 같은 종류가 연속될 확률 — Crossy Road식 "잔디 잔디 도로 도로 물 잔디" 군집.
// 0이면 매 row 독립, 0.6이면 평균 2.5 row 연속.
export const ROW_CLUSTER_PROB = 0.55;

// ── 난이도 곡선 (도달 row 기준) ─────────────────────────────────────────────
// flowSpeed/crocSpeed 단위는 col/ms — 즉 1ms당 이동하는 col 수.
// 0.001 col/ms = 1초당 1칸. 9칸 가로지르려면 9초.
//
// 단위 수정 전엔 0.025 col/ms = 1초당 25칸 = 9칸을 0.36초만에 가로질러
// 시작 직후 모든 lotus가 한쪽 끝으로 밀려 사라지는 듯이 보였음.
export interface DifficultyTier {
  fromRow: number;
  flowSpeed: number;
  crocRatio: number;
  crocSpeed: number;
}

export const DIFFICULTY_TIERS: DifficultyTier[] = [
  // 9칸 가로지르는 데 약 11초 / 6초 / 3.6초 / 2.25초.
  // crocRatio: Crossy Road처럼 도로 줄(악어)이 충분히 자주 등장하도록 상향.
  { fromRow: 0, flowSpeed: 0.0008, crocRatio: 0.3, crocSpeed: 0.0015 },
  { fromRow: 10, flowSpeed: 0.0015, crocRatio: 0.35, crocSpeed: 0.0025 },
  { fromRow: 25, flowSpeed: 0.0025, crocRatio: 0.4, crocSpeed: 0.004 },
  { fromRow: 50, flowSpeed: 0.004, crocRatio: 0.45, crocSpeed: 0.0065 },
];

// 발판 종류
export const SMALL_LOTUS_SPEED_MULT = 1.6; // 작은 잎은 큰 잎보다 빠르게 흐름
export const SMALL_LOTUS_SCALE = 0.62; // 동일 이미지를 스케일로만 작게

// 점프 사선 호 — 점프 중에 화면상 살짝 떠올랐다가 도착.
export const JUMP_ARC_HEIGHT_PX = 22;

/**
 * 게임 튜닝 상수 한 곳에 모음.
 *
 * 모든 속도는 초당(per second) 단위로 정의한다.
 * deltaTime과 곱해서 사용하므로 프레임 레이트에 무관하게 동일한 체감이 나온다.
 *
 * 밸런스 조정 시 이 파일만 수정하면 된다.
 */

// ===== 월드 =====
// 디자인 기준 해상도: 1280×720 (16:9). 셸이 제공하는 16:9 박스에 정확히 매핑되도록.
// 이전 800×600(4:3)에서 모든 상수를 ~1.5x 스케일 (대각선 기준 sqrt(1.6×1.2) ≈ 1.385,
// 시각 일관성 위해 round-up 1.5x 적용).
export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;

// ===== 플레이어 =====
/**
 * 히트박스 반지름(px). 충돌 판정에만 사용.
 * 비주얼(75x62)의 약 64~78% 수준 — 날개에 스쳐도 자연스럽게 사망.
 */
export const PLAYER_RADIUS = 24;
/** 비주얼 가로 크기(px). 1280 월드 기준 약 5.86% 폭. */
export const PLAYER_VISUAL_WIDTH = 75;
/** 비주얼 세로 크기(px). 원본 비율(50:41 ≈ 1.22) 유지. */
export const PLAYER_VISUAL_HEIGHT = 62;
/** 초당 이동 거리(px). 1280 화면 절반(640)을 약 1.4초에 가로지름. */
export const PLAYER_SPEED_PER_SEC = 450;

// ===== 총알 =====
/** 히트박스 반지름(px). 총알 비주얼(14x56)의 가로 기준 절반 정도. */
export const BULLET_RADIUS = 6;
/** 비주얼 가로 크기(px). 9 → 14. */
export const BULLET_VISUAL_WIDTH = 14;
/** 비주얼 세로 크기(px). 37 → 56. */
export const BULLET_VISUAL_HEIGHT = 56;
/** 페이즈 1의 총알 기본 속도(px/s). 150 → 225. */
export const BULLET_BASE_SPEED_PER_SEC = 225;
/** 페이즈 1 단계당 총알 속도 증가량(px/s). 30 → 45. */
export const BULLET_SPEED_INCREMENT_PER_PHASE = 45;
/**
 * 총알 발사 시 플레이어를 향한 각도에 추가되는 랜덤 편차(라디안).
 * ±0.25 = 최대 약 14.3도 편차. 너무 정확하게 날아오면 피할 수 없음.
 */
export const BULLET_ANGLE_JITTER = 0.25;

// ===== 스폰 =====
/** 페이즈 1 기준 초당 스폰 수. 페이즈가 올라갈수록 비례 증가. */
export const SPAWN_RATE_PER_SEC_PHASE_1 = 1.5;
/** 페이즈당 스폰 레이트 증가분. */
export const SPAWN_RATE_INCREMENT_PER_PHASE = 1.0;
/** 화면 밖에서 스폰될 때 경계로부터의 여백(px). 20 → 30. */
export const SPAWN_OFFSCREEN_MARGIN = 30;
/** 화면 밖으로 이 거리 이상 나가면 총알 제거. 40 → 60. */
export const DESPAWN_MARGIN = 60;

// ===== 게임 진행 =====
/** 전체 게임 시간(초). 이 시간을 버티면 클리어. */
export const GAME_DURATION_SEC = 60;
/** 페이즈 전환 주기(초). 60초 / 10초 = 총 6페이즈. */
export const PHASE_DURATION_SEC = 10;
/** 카운트다운 시작 숫자. */
export const COUNTDOWN_START = 3;

// ===== 프레임 =====
/**
 * deltaTime 상한(초). 탭 전환 후 돌아오면 dt가 수 초로 튀는데,
 * 이때 모든 총알이 순간이동해서 플레이어를 관통해버리는 걸 방지.
 */
export const MAX_DELTA_TIME_SEC = 0.05;

// ===== 배경 =====
/**
 * 별 레이어 설정. 각 레이어는 독립적으로 관리되며
 * 원근감을 위해 속도/크기/밝기를 다르게 한다.
 *
 * [설계 의도]
 * - 먼 별: 작고 어둡고 천천히 → 깊이감
 * - 가까운 별: 크고 밝고 빠르게 → 움직임 강조
 * - 일부 별은 "glow" 플래그로 후광 효과
 */
export const STAR_LAYERS = [
  // 가장 먼 층: 작은 점들 많이 — 밀도감
  { count: 120, speedPerSec: 4,  sizeMin: 0.4, sizeMax: 1.0, alpha: 0.45, glow: false },
  // 중간 층: 중간 크기
  { count: 60,  speedPerSec: 9,  sizeMin: 1.0, sizeMax: 1.8, alpha: 0.75, glow: false },
  // 가까운 층: 큰 별, 후광 있음 — 시선 포인트
  { count: 15,  speedPerSec: 16, sizeMin: 1.8, sizeMax: 2.8, alpha: 1.0,  glow: true  },
] as const;

/**
 * 배경 그라디언트 색상.
 * 짙은 남색 톤으로 이미지 배경 느낌 재현. 탄막 가독성을 위해 충분히 어둡게.
 */
export const BACKGROUND_GRADIENT = {
  top: '#0b1330',      // 짙은 남색 (이미지 상단 느낌)
  bottom: '#050916',   // 거의 검정에 가까운 남색 (이미지 하단 느낌)
} as const;

/**
 * 성운(nebula) 설정. radialGradient 덩어리로 표현.
 * 고정 위치 — 움직이지 않아 게임 중 눈의 피로 없음.
 *
 * 위치는 0~1 비율 (WORLD_WIDTH/HEIGHT에 곱해서 사용).
 * alpha는 최대 0.15 수준으로 제한 — 탄막 가독성 보호.
 */
export const NEBULAE = [
  {
    xRatio: 0.45, yRatio: 0.35,
    radius: 420,  // 280 → 420 (1.5x)
    color: '#5a2a7a',  // 보라
    alpha: 0.18,
  },
  {
    xRatio: 0.55, yRatio: 0.70,
    radius: 330,  // 220 → 330 (1.5x)
    color: '#7a2a55',  // 분홍
    alpha: 0.15,
  },
  {
    xRatio: 0.20, yRatio: 0.55,
    radius: 270,  // 180 → 270 (1.5x)
    color: '#2a4a7a',  // 푸른색 (약간만)
    alpha: 0.12,
  },
] as const;
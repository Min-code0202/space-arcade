import type { RuneKey } from './types';

/**
 * 게임 튜닝 상수 한 곳에 모음.
 * 모든 값은 Phase A placeholder 단계의 시작값. 실제 플레이 후 데이터 보고 조절한다.
 */

// ===== 라운드 =====
/**
 * 한 라운드의 PLAYING 시간(초).
 *
 * BE의 DURATION_SEC=60에서 TUTORIAL 5초만큼 줄여 55. BE force-end는
 * scheduledStartAt + COUNTDOWN(3) + 60 = +63s. FE는 TUTORIAL(5) +
 * COUNTDOWN(3) + PLAYING(55) = 63s로 정확히 맞춤.
 */
export const ROUND_DURATION_SEC = 55;
/** 카운트다운 시작 숫자(3 → 2 → 1 → 0). */
export const COUNTDOWN_START = 3;
/** 마운트 후 강제 시청하는 튜토리얼 시간(초). 끝나면 자동으로 카운트다운으로 전이. */
export const TUTORIAL_DURATION_SEC = 5;

// ===== 룬 =====
export const RUNE_KEYS: readonly RuneKey[] = ['D', 'F', 'J', 'K'] as const;

// ===== 시퀀스 길이 곡선 =====
/**
 * length(idx) = min(BASE + floor(idx / STEP_DIVISOR), MAX)
 * 예: BASE=5, STEP_DIVISOR=2, MAX=12 → 5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,...
 */
export const SEQUENCE_LENGTH_BASE = 5;
export const SEQUENCE_LENGTH_MAX = 12;
export const SEQUENCE_LENGTH_STEP_DIVISOR = 2;

// ===== 콤보 =====
/**
 * 콤보 배율 캡. 1콤보당 +1배수, 캡 도달 시 고정.
 * 첫 정답 = 콤보 1 = 배율 1, 두 번째 정답 = 콤보 2 = 배율 2, ...
 */
export const COMBO_CAP = 5;

// ===== 미스 패널티 =====
/**
 * 틀린 키 입력 시 모든 입력을 무시하는 lockout 기간(초).
 * 없으면 키 매싱(D F J K 무작위 연타)으로 운만 좋으면 시퀀스가 풀려버린다.
 *
 * 추가 미스가 lockout을 연장하지는 않음 — 한 번 들어가면 끝까지 버틴 후 풀림.
 * 이 값은 사용자 체감을 보고 0.3~0.8 사이에서 튜닝.
 */
export const MISS_LOCKOUT_SEC = 0.5;

// ===== 점수 =====
/** 정답 룬 1개당 기본 점수 (배율 곱하기 전). */
export const BASE_SCORE_PER_RUNE = 100;
/** 시퀀스 1개 완성 시 추가 보너스 (배율 곱하기 전). */
export const SEQUENCE_COMPLETE_BONUS = 200;

// ===== UI / 미리보기 =====
/** 화면에 미리 보여줄 다음 시퀀스 개수 (현재 시퀀스 제외). */
export const SEQUENCE_PREVIEW_COUNT = 2;

/**
 * SPELL_CASTING 외부 에셋 레지스트리.
 *
 * Vite가 import 시점에 URL로 변환 (해시된 dist 경로 또는 dev 절대 경로).
 * 라이선스 정보는 assets/README.md 참조.
 *
 * 에셋이 git에 포함되지 않으므로 다른 환경에서 빌드할 때 누락되면 import 실패.
 * 그 경우 assets/README.md 가이드대로 다운로드 후 placeholder 이름으로 복사.
 */

// 캐릭터 (GandalfHardcore Wizard, 384x704, 64x64 frame, 6 col × 11 row)
import wizardSheet from './assets/wizard/wizard.png';
// 적 (Elthen Training Dummy, 256x96, 32x32 frame, 8 col × 3 row)
import dummySheet from './assets/dummy/dummy.png';
// 마법 발사체 (288x96, 24x24 frame, 12 col × 4 row 가정 — 4 rows = 4 elements)
import projectileSheet from './assets/wizard/Projectile sheet.png';
// 4원소 룬 아이콘 (32x32 단일 PNG)
import runeFire from './assets/runes/fire.png';
import runeWater from './assets/runes/water.png';
import runeWind from './assets/runes/wind.png';
import runeEarth from './assets/runes/earth.png';

import type { RuneKey } from './core/types';

export const ASSETS = {
  wizard: {
    sheet: wizardSheet,
    frameW: 64,
    frameH: 64,
    cols: 6,
    rows: 11,
  },
  dummy: {
    sheet: dummySheet,
    frameW: 32,
    frameH: 32,
    cols: 8,
    rows: 3,
  },
  rune: {
    D: runeFire,
    F: runeWater,
    J: runeWind,
    K: runeEarth,
  } satisfies Record<RuneKey, string>,
  projectile: {
    sheet: projectileSheet,
    /**
     * 가로 trail 형태 — 6 cols × 6 rows, 48x16 (288/48 = 6, 96/16 = 6).
     * sheet의 발사체는 default로 좌측향이라 우측(적 방향)으로 보이려면 180도 회전.
     * 회전과 표시 크기는 ProjectileLayer에서 적용.
     * 6 rows 중 0~3을 4 룬에 매핑, 4~5는 미사용 (또는 추후 시퀀스 길이별 변형).
     */
    frameW: 48,
    frameH: 16,
    cols: 6,
    rows: 6,
    rowByRune: { D: 0, F: 1, J: 2, K: 3 } satisfies Record<RuneKey, number>,
  },
} as const;

export const PROJECTILE_ANIM = {
  /** 6프레임 loop, 100ms/frame (≈0.6초 한 사이클). 발사 지속 0.65초와 비슷. */
  fly: { startCol: 0, frameCount: 6, frameDurationMs: 100, loop: true },
} as const;

/**
 * 캐릭터 모션 정의 — 시트의 어느 row에서 몇 프레임을 어떤 속도로 재생할지.
 *
 * GandalfHardcore Wizard sheet는 row 별로 다른 모션 (실제 매핑은 추정).
 * 시각적으로 어색하면 이 row 값만 조정.
 *
 *   idle         : row 0  (서서 흔들리는 기본 자세)
 *   castByRune.D : row 4  (cast prep — 첫 번째 빛이 모이는 단계 추정)
 *   castByRune.F : row 5  (cast peak — 가장 강한 빛이 보이는 단계)
 *   castByRune.J : row 6  (cast follow — 잔광이 흩어지는 단계)
 *   castByRune.K : row 7  (다른 캐스팅 변형 — 어색하면 row 값 조정)
 *   castFinal    : row 5  (시퀀스 완성 시 큰 cast)
 */
export const WIZARD_ANIM = {
  idle: { row: 0, startCol: 0, frameCount: 6, frameDurationMs: 200, loop: true },
  castByRune: {
    D: { row: 4, startCol: 0, frameCount: 6, frameDurationMs: 35, loop: false },
    F: { row: 5, startCol: 0, frameCount: 6, frameDurationMs: 35, loop: false },
    J: { row: 6, startCol: 0, frameCount: 6, frameDurationMs: 35, loop: false },
    K: { row: 7, startCol: 0, frameCount: 6, frameDurationMs: 35, loop: false },
  } satisfies Record<RuneKey, SpriteAnimSpec>,
  castFinal: { row: 5, startCol: 0, frameCount: 6, frameDurationMs: 80, loop: false },
} as const;

export const DUMMY_ANIM = {
  /**
   * Idle: row 0, 4 frames, 250ms/frame (1초 loop).
   * 시트가 8 cols × 3 rows라 row 0가 통째로 idle인 줄 알았으나
   * 실제로는 row 0의 앞 4프레임이 idle, 뒤 4프레임이 다른 모션 (회전/recoil 추정).
   * 끊김으로 보였던 게 그 전환 → 4 frames으로 보정.
   */
  idle: { row: 0, startCol: 0, frameCount: 4, frameDurationMs: 250, loop: true },
  /** Hit: row 0의 후반 4 frames(startCol 4) — recoil 모션 추정. */
  hit: { row: 0, startCol: 4, frameCount: 4, frameDurationMs: 90, loop: false },
} as const;

export type SpriteAnimSpec = {
  row: number;
  startCol: number;
  frameCount: number;
  frameDurationMs: number;
  loop: boolean;
};

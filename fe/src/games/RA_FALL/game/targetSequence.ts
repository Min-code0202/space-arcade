// 시드 기반 표적 spawn 시퀀스 — 모든 클라이언트가 같은 spawn 패턴 → 공정.
// 60초 라운드 동안 랜덤 간격으로 표적 spawn, 각각 위치/크기/이동 패턴까지 결정론적.
//
// SCORE_UPDATE는 명중 시 점수 합 (사용자 입력 의존)이라 다르지만,
// "어떤 표적이 언제 어디에" 부분은 동일.

import { SeededRandom } from './SeededRandom'
import {
  ROUND_DURATION_MS,
  TARGET_AREA_LEFT,
  TARGET_AREA_RIGHT,
  TARGET_AREA_TOP,
  TARGET_AREA_BOT,
  TARGET_RADIUS_MIN,
  TARGET_RADIUS_MAX,
  TARGET_LIFETIME_MIN_S,
  TARGET_LIFETIME_MAX_S,
  TARGET_SPAWN_INTERVAL_MIN_S,
  TARGET_SPAWN_INTERVAL_MAX_S,
  TARGET_MOVE_AMPLITUDE,
  TARGET_MOVE_PERIOD_MIN_S,
  TARGET_MOVE_PERIOD_MAX_S,
  TARGET_TILT_MAX,
} from './constants'

export interface TargetSpawn {
  /** 고유 id (충돌·UI key) */
  id: number
  /** spawn 시각 (ms, 게임 시작 기준) */
  spawnAt: number
  /** despawn 시각 (ms) */
  despawnAt: number
  /** 중심 좌표 (px, canvas 기준). 이동은 cx ± amplitude × sin(t/period) */
  cx: number
  cy: number
  /** 표적 외곽 반지름 (10ring 표준 — 안쪽으로 동심원 9개) */
  radius: number
  /** 좌우 swing amplitude/period (s) — 0이면 고정 */
  moveAmp: number
  movePeriod: number
  /** 표적 회전 각도 (radians) — 정면 X, 비스듬한 시각. 충돌도 이 각도로 ellipse 회전. */
  tilt: number
}

function lerp(rng: SeededRandom, lo: number, hi: number): number {
  return lo + rng.next() * (hi - lo)
}

/**
 * 시드 → 60초 분량 spawn 시퀀스.
 * 라운드 시작(t=0)부터 ROUND_DURATION_MS까지 표적이 차례로 spawn.
 * 각 표적은 [spawnAt, despawnAt) 동안 화면에 있음.
 */
export function buildTargetSequence(seed: number): TargetSpawn[] {
  const rng = new SeededRandom(seed)
  const out: TargetSpawn[] = []
  let t = 600           // 첫 표적은 0.6s 후
  let id = 1
  while (t < ROUND_DURATION_MS - 1000) {
    const lifetime = lerp(rng, TARGET_LIFETIME_MIN_S, TARGET_LIFETIME_MAX_S) * 1000
    const cx = lerp(rng, TARGET_AREA_LEFT + TARGET_MOVE_AMPLITUDE, TARGET_AREA_RIGHT - TARGET_MOVE_AMPLITUDE)
    const cy = lerp(rng, TARGET_AREA_TOP, TARGET_AREA_BOT)
    const radius = lerp(rng, TARGET_RADIUS_MIN, TARGET_RADIUS_MAX)
    // 50% 확률로 이동 표적, 50% 고정
    const isMoving = rng.next() < 0.5
    const moveAmp = isMoving ? TARGET_MOVE_AMPLITUDE * (0.5 + rng.next() * 0.5) : 0
    const movePeriod = lerp(rng, TARGET_MOVE_PERIOD_MIN_S, TARGET_MOVE_PERIOD_MAX_S)
    // 표적마다 ±TARGET_TILT_MAX 안에서 랜덤 tilt — 정면 X, 비스듬한 시각
    const tilt = (rng.next() - 0.5) * 2 * TARGET_TILT_MAX
    out.push({
      id: id++,
      spawnAt: t,
      despawnAt: Math.min(ROUND_DURATION_MS, t + lifetime),
      cx, cy, radius, moveAmp, movePeriod, tilt,
    })
    t += lerp(rng, TARGET_SPAWN_INTERVAL_MIN_S, TARGET_SPAWN_INTERVAL_MAX_S) * 1000
  }
  return out
}

/** 표적의 현재 x 좌표 (이동 표적이면 sin swing). */
export function targetCurrentX(spawn: TargetSpawn, elapsedMs: number): number {
  if (spawn.moveAmp <= 0) return spawn.cx
  const t = (elapsedMs - spawn.spawnAt) / 1000
  return spawn.cx + spawn.moveAmp * Math.sin((t / spawn.movePeriod) * Math.PI * 2)
}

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
  TARGET_SPAWN_INTERVAL_MIN_S,
  TARGET_SPAWN_INTERVAL_MAX_S,
  TARGET_MOVE_AMPLITUDE,
  TARGET_MOVE_PERIOD_MIN_S,
  TARGET_MOVE_PERIOD_MAX_S,
  TARGET_TILT_MAX,
  TARGET_SPECS,
  FEVER_SPAWN_CX_MIN,
  FEVER_SPAWN_CX_MAX,
  pickTargetKind,
  phaseAt,
  type TargetKind,
} from './constants'

export interface TargetSpawn {
  id: number
  spawnAt: number
  despawnAt: number
  cx: number
  cy: number
  radius: number
  moveAmp: number
  movePeriod: number
  /** 표적 회전 각도 (radians) — 비스듬한 시각. 충돌도 이 각도로 ellipse 회전. */
  tilt: number
  /** 표적 종류 — sun/moon/star. 시각·점수·행동 차등. */
  kind: TargetKind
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
  let t = 600
  let id = 1
  while (t < ROUND_DURATION_MS - 1000) {
    // Phase에 따라 kind 결정 — sun/moon/star는 해당 페이즈에서만, fever는 random
    const phase = phaseAt(t)
    const kind: TargetKind = phase.kind === 'random' ? pickTargetKind(rng.next()) : phase.kind
    const spec = TARGET_SPECS[kind]
    const lifetime = lerp(rng, spec.lifetimeMinMs / 1000, spec.lifetimeMaxMs / 1000) * 1000
    const radius = lerp(rng, spec.rMin, spec.rMax)
    // FEVER: 활 근처 spawn (빠른 연사 가능). 그 외: 원거리 spawn.
    const cx = phase.phase === 'fever'
      ? lerp(rng, FEVER_SPAWN_CX_MIN, FEVER_SPAWN_CX_MAX)
      : lerp(rng, TARGET_AREA_LEFT + TARGET_MOVE_AMPLITUDE, TARGET_AREA_RIGHT - TARGET_MOVE_AMPLITUDE)
    // kind별 cy 범위 (sun=상단 고정, moon/star=넓게 분포)
    const cy = lerp(rng, spec.cyMin, spec.cyMax)
    // swingFactor=0이면 항상 정적 (sun). 그 외는 50% 확률로 이동.
    const isMoving = spec.swingFactor > 0 && rng.next() < 0.5
    const moveAmp = isMoving ? TARGET_MOVE_AMPLITUDE * spec.swingFactor * (0.5 + rng.next() * 0.5) : 0
    const movePeriod = lerp(rng, TARGET_MOVE_PERIOD_MIN_S, TARGET_MOVE_PERIOD_MAX_S)
    const tilt = (rng.next() - 0.5) * 2 * TARGET_TILT_MAX
    // despawn은 lifetime, 라운드 끝, **phase 끝** 중 가장 빠른 시점.
    // phase 전환 시 잔재 표적이 다음 phase로 넘어가지 않게 (clean transition).
    const despawnAt = Math.min(ROUND_DURATION_MS, t + lifetime, phase.endMs)
    out.push({
      id: id++,
      spawnAt: t,
      despawnAt,
      cx, cy, radius, moveAmp, movePeriod, tilt, kind,
    })
    // FEVER 페이즈에서는 spawn 간격 절반으로 (빠른 연사 + 표적 풍부)
    const intervalMul = phase.phase === 'fever' ? 0.5 : 1.0
    t += lerp(rng, TARGET_SPAWN_INTERVAL_MIN_S, TARGET_SPAWN_INTERVAL_MAX_S) * 1000 * intervalMul
  }
  return out
}

/** 표적의 현재 x 좌표 (이동 표적이면 sin swing). */
export function targetCurrentX(spawn: TargetSpawn, elapsedMs: number): number {
  if (spawn.moveAmp <= 0) return spawn.cx
  const t = (elapsedMs - spawn.spawnAt) / 1000
  return spawn.cx + spawn.moveAmp * Math.sin((t / spawn.movePeriod) * Math.PI * 2)
}

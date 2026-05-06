// 페이즈별 TARGET 합 시퀀스 — 시드 기반 결정론적.
// 60s 게임을 20s × 3 페이즈로 분할, 각 페이즈마다 다른 TARGET (사과게임 원작 = 항상 10).
// 저작권 회피 + 게임성 ↑ + 시드별 유니크 시퀀스.
//
// TARGET 후보: 7~14 (1~9 사과 합으로 자연스럽게 만들 수 있는 범위).
// - 너무 작으면(예: 5): 단일 셀이나 매우 작은 영역만 → 게임 단조
// - 너무 크면(예: 20+): 큰 영역 필요 → 클리어 어려움 + 변별 X

import { SeededRandom } from './SeededRandom'
import { ROUND_DURATION_MS } from './constants'

/** 한 페이즈 = 20초. 60s 게임 = 3 페이즈. */
export const PHASE_DURATION_MS = 20_000
export const PHASE_COUNT = Math.ceil(ROUND_DURATION_MS / PHASE_DURATION_MS)

const TARGET_CANDIDATES = [8, 9, 10, 11, 12, 13, 14]

/**
 * 시드 → 페이즈별 TARGET 시퀀스 (길이 PHASE_COUNT).
 * 같은 시드 → 같은 시퀀스 (모든 플레이어 동일 — 공정성).
 */
export function buildTargetSequence(seed: number): number[] {
  const rng = new SeededRandom(seed)
  const sequence: number[] = []
  let prev = -1
  for (let i = 0; i < PHASE_COUNT; i++) {
    // 직전 페이즈와 다른 값 선택 (변화감 보장)
    let next: number
    do {
      next = TARGET_CANDIDATES[rng.nextInt(0, TARGET_CANDIDATES.length - 1)]
    } while (next === prev && TARGET_CANDIDATES.length > 1)
    sequence.push(next)
    prev = next
  }
  return sequence
}

/**
 * 경과 시간 → 현재 페이즈 인덱스 (0-based).
 * 경계: elapsed=0 → 0, elapsed=20000 → 1, elapsed=40000 → 2, elapsed≥60000 → PHASE_COUNT-1 (cap)
 */
export function currentPhaseIndex(elapsedMs: number): number {
  return Math.min(PHASE_COUNT - 1, Math.floor(Math.max(0, elapsedMs) / PHASE_DURATION_MS))
}

/** 현재 페이즈 종료까지 남은 시간 (ms). 게임 종료 전까지만 의미 있음. */
export function timeUntilNextPhase(elapsedMs: number): number {
  const phase = currentPhaseIndex(elapsedMs)
  if (phase >= PHASE_COUNT - 1) return 0
  return (phase + 1) * PHASE_DURATION_MS - elapsedMs
}

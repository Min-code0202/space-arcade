import { PLAGUE_APOTHECARY_SOUNDS } from '../assets'

// SFX 인스턴스 풀 — 빠른 드래그 시 매번 new Audio() 생성하던 것을 단일 인스턴스 재사용으로 변경.
// 자산 미존재/네트워크 실패/autoplay 차단 → silent.
//
// 같은 인스턴스를 currentTime=0으로 리셋해 재재생 → GC 부담 0, 약간의 지연도 무시 수준.
const pool = new Map<string, HTMLAudioElement>()

function getOrCreate(url: string, volume: number): HTMLAudioElement | null {
  let a = pool.get(url)
  if (!a) {
    try {
      a = new Audio(url)
      a.preload = 'auto'
      a.volume = volume
      pool.set(url, a)
    } catch {
      return null
    }
  }
  return a
}

function playOnce(url: string, volume = 0.55) {
  const a = getOrCreate(url, volume)
  if (!a) return
  try {
    a.currentTime = 0
    a.volume = volume
    a.play().catch(() => { /* silent */ })
  } catch { /* silent */ }
}

/** 약병 제거 성공 — 처방 완성. */
export function playCraftSfx() {
  playOnce(PLAGUE_APOTHECARY_SOUNDS.craft, 0.5)
}

/** 합 ≠ TARGET — 실패 buzz. 너무 자주 울리지 않게 살짝 작게. */
export function playFailSfx() {
  playOnce(PLAGUE_APOTHECARY_SOUNDS.fail, 0.35)
}

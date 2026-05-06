import { RA_FALL_SOUNDS } from '../assets'

// SFX pool — PLAGUE 패턴 일치. 단일 인스턴스 currentTime=0 재생, GC 부담 0.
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

function playOnce(url: string, volume = 0.5) {
  const a = getOrCreate(url, volume)
  if (!a) return
  try {
    a.currentTime = 0
    a.volume = volume
    a.play().catch(() => { /* silent */ })
  } catch { /* silent */ }
}

export function playHitSfx() { playOnce(RA_FALL_SOUNDS.hit, 0.55) }
export function playMissSfx() { playOnce(RA_FALL_SOUNDS.miss, 0.35) }
export function playDrawSfx() { playOnce(RA_FALL_SOUNDS.draw, 0.4) }
export function playReleaseSfx() { playOnce(RA_FALL_SOUNDS.release, 0.45) }

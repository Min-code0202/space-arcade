import { RA_FALL_SOUNDS } from '../assets'
import type { TargetKind } from './constants'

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

// 표적 종류별 명중 사운드 — sun(둔탁한 thump) / moon(부드러운 ring) / star(맑은 chime).
// 별도 에셋 미준비 시 fallback으로 hit.mp3.
const HIT_BY_KIND: Record<TargetKind, string> = {
  sun:  RA_FALL_SOUNDS.hitSun,
  moon: RA_FALL_SOUNDS.hitMoon,
  star: RA_FALL_SOUNDS.hitStar,
}

export function playHitSfx(kind?: TargetKind) {
  // kind 없거나 특화 사운드 미로딩 시 기본 hit으로 fallback.
  // (Audio 객체는 src 404여도 생성 OK, play()만 silently fail)
  const url = kind ? HIT_BY_KIND[kind] : RA_FALL_SOUNDS.hit
  playOnce(url, 0.55)
}
export function playMissSfx() { playOnce(RA_FALL_SOUNDS.miss, 0.35) }
export function playDrawSfx() { playOnce(RA_FALL_SOUNDS.draw, 0.4) }
export function playReleaseSfx() { playOnce(RA_FALL_SOUNDS.release, 0.45) }

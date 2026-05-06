import { PLAGUE_APOTHECARY_SOUNDS } from '../assets'

// 자산 미존재 / 네트워크 실패 / autoplay 차단 → silent
// SFX는 짧은 1회 재생이라 retry 불필요 (BGM과 다른 정책)
function playOnce(url: string, volume = 0.55) {
  try {
    const a = new Audio(url)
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

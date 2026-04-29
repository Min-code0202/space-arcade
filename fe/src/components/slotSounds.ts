// 슬롯머신 SFX — Web Audio API 순수 합성. 에셋 파일 0개.
//
// 3가지 사운드:
//   - tick():   릴 회전 중 1회 (반복 호출 → 빠른 클릭 사운드)
//   - stop():   각 릴이 멈출 때 — "쿵" + 짧은 메탈릭 디케이
//   - reveal(): 마지막 릴 착지 후 성공 코드 (C major arpeggio)
//
// 브라우저 autoplay 정책 우회를 위해 첫 사용자 입력 시점 또는 SlotReveal mount 직후
// unlock() 한 번 호출 권장.

let ctx: AudioContext | null = null
let masterGain: GainNode | null = null
let muted = false

function ensure(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    ctx = new Ctor()
    masterGain = ctx.createGain()
    masterGain.gain.value = 0.35   // 전반적으로 작게 — 게임 BGM에 묻히지 않도록
    masterGain.connect(ctx.destination)
  }
  return ctx
}

export function unlock(): void {
  const c = ensure()
  if (c && c.state === 'suspended') c.resume().catch(() => undefined)
}

export function setMuted(v: boolean): void {
  muted = v
}

// ── 단일 톤 합성 헬퍼 ───────────────────────────────────────────────
function tone(opts: {
  freq: number
  type?: OscillatorType
  durationMs: number
  attackMs?: number
  releaseMs?: number
  gain?: number
  freqEndRatio?: number       // 종료 시점의 freq 배율 (chirp/sweep용)
  startOffsetMs?: number      // 누적 호출 타이밍 어긋남 방지용
}): void {
  if (muted) return
  const c = ensure()
  if (!c || !masterGain) return
  const now = c.currentTime + (opts.startOffsetMs ?? 0) / 1000
  const dur = opts.durationMs / 1000
  const attack  = (opts.attackMs ?? 5) / 1000
  const release = (opts.releaseMs ?? 60) / 1000
  const peak = opts.gain ?? 0.35

  const osc = c.createOscillator()
  const g = c.createGain()
  osc.type = opts.type ?? 'square'
  osc.frequency.setValueAtTime(opts.freq, now)
  if (opts.freqEndRatio && opts.freqEndRatio !== 1) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, opts.freq * opts.freqEndRatio),
      now + dur,
    )
  }
  g.gain.setValueAtTime(0, now)
  g.gain.linearRampToValueAtTime(peak, now + attack)
  g.gain.setValueAtTime(peak, now + Math.max(attack, dur - release))
  g.gain.linearRampToValueAtTime(0, now + dur)

  osc.connect(g).connect(masterGain)
  osc.start(now)
  osc.stop(now + dur + 0.02)
}

// ── 공개 SFX ────────────────────────────────────────────────────────
/** 릴 회전 중 1tick. 호출자가 setInterval로 반복. */
export function tick(): void {
  tone({ freq: 1800, type: 'square', durationMs: 28, attackMs: 1, releaseMs: 12, gain: 0.18 })
}

/** 한 릴이 착지하는 순간 — 둔탁한 "쿵" + 메탈릭 디케이. */
export function stop(): void {
  // low thud
  tone({ freq: 220, type: 'sine',     durationMs: 180, attackMs: 2, releaseMs: 140, gain: 0.40, freqEndRatio: 0.5 })
  // metallic ring
  tone({ freq: 880, type: 'triangle', durationMs: 220, attackMs: 1, releaseMs: 180, gain: 0.20, startOffsetMs: 10 })
}

/** 마지막 릴 착지 후 성공 코드 — C major arpeggio (C5 E5 G5 C6). */
export function reveal(): void {
  const notes = [
    { freq: 523.25, delay: 0 },     // C5
    { freq: 659.25, delay: 90 },    // E5
    { freq: 783.99, delay: 180 },   // G5
    { freq: 1046.5, delay: 290 },   // C6
  ]
  for (const n of notes) {
    tone({
      freq: n.freq,
      type: 'triangle',
      durationMs: 320,
      attackMs: 8,
      releaseMs: 220,
      gain: 0.32,
      startOffsetMs: n.delay,
    })
  }
}

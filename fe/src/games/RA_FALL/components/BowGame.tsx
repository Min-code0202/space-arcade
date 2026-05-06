import { useEffect, useMemo, useRef, useState } from 'react'
import { RA_FALL_ASSETS } from '../assets'
import { COLOR, RING_COLORS, FONT_NUMERIC } from '../tokens'
import {
  CANVAS_W, CANVAS_H,
  BOW_X, BOW_Y, BOW_RADIUS,
  MAX_DRAG_DIST, MIN_DRAG_DIST,
  ARROW_SPEED_MAX, ARROW_GRAVITY, ARROW_LIFETIME, ARROW_LENGTH,
  TARGET_RING_COUNT, ringScore,
  COMBO_MULTIPLIER_STEP, COMBO_MULTIPLIER_CAP,
} from '../game/constants'
import { buildTargetSequence, targetCurrentX, type TargetSpawn } from '../game/targetSequence'
import { playHitSfx, playMissSfx, playReleaseSfx } from '../game/sfx'

interface BowGameProps {
  seed: number
  paused: boolean
  /** 게임 시작(intro 끝난) 직후 → 매 프레임의 elapsedMs (게임 시작 후 0~60000) */
  elapsedMs: number
  /** 점수가 변경될 때 호출. 호출자가 throttle/state로 처리. */
  onScoreChange: (totalScore: number, combo: number) => void
}

interface Arrow {
  id: number
  x: number; y: number       // 현재 위치
  vx: number; vy: number     // 속도 (px/s)
  life: number               // 잔여 시간 (s)
  hitTargetId: number | null // 명중한 표적 (있으면 해당 표적에 박힌 채로 짧게 잔존)
}

/**
 * 활쏘기 메인 캔버스.
 * - 좌측 활(고정) 위에서 mousedown → drag로 활시위 당김 (방향 = 발사 반대, 거리 = 파워).
 * - mouseup 시 화살 발사. 화살은 약한 중력 적용 포물선.
 * - 우측 영역에 표적이 시드 spawn 시퀀스대로 등장. 화살 끝점 vs 표적 중심 거리 → ring 점수.
 * - 표적 명중 시 hit SFX + score, miss(despawn 또는 화살 lifetime out) 시 콤보 0.
 */
export function BowGame({ seed, paused, elapsedMs, onScoreChange }: BowGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  // 시드 기반 표적 시퀀스 (memo)
  const sequence = useMemo(() => buildTargetSequence(seed), [seed])

  // 화살 (mutable refs — 캔버스 RAF에서 직접 갱신, 재렌더 X)
  const arrowsRef = useRef<Arrow[]>([])
  const arrowIdRef = useRef(1)
  // 명중·미스 표적 id → 점수 매겨짐 / 사라짐
  const consumedRef = useRef<Set<number>>(new Set())
  const missedRef = useRef<Set<number>>(new Set())
  const totalScoreRef = useRef(0)
  const comboRef = useRef(0)

  // 드래그 상태
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)

  // 이미지 자산 (동기 로드 trigger — 표적 자산 미존재 시 도형 fallback)
  const imgsRef = useRef<{ bg: HTMLImageElement; bow: HTMLImageElement; arrow: HTMLImageElement; target: HTMLImageElement }>(
    {
      bg: new Image(), bow: new Image(), arrow: new Image(), target: new Image(),
    },
  )
  useEffect(() => {
    imgsRef.current.bg.src = RA_FALL_ASSETS.bg
    imgsRef.current.bow.src = RA_FALL_ASSETS.bow
    imgsRef.current.arrow.src = RA_FALL_ASSETS.arrow
    imgsRef.current.target.src = RA_FALL_ASSETS.target
  }, [])

  // 캔버스 좌표 → CSS 좌표 → DPR 처리
  const cssToCanvas = (e: React.PointerEvent) => {
    const c = canvasRef.current
    if (!c) return null
    const r = c.getBoundingClientRect()
    return {
      x: ((e.clientX - r.left) / r.width) * CANVAS_W,
      y: ((e.clientY - r.top) / r.height) * CANVAS_H,
    }
  }

  // 입력 (드래그)
  const onPointerDown = (e: React.PointerEvent) => {
    if (paused) return
    const p = cssToCanvas(e)
    if (!p) return
    // 활 hit zone 안에서만 드래그 시작 (오발 방지)
    const dx = p.x - BOW_X, dy = p.y - BOW_Y
    if (Math.sqrt(dx * dx + dy * dy) > BOW_RADIUS * 2.2) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag(p)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag || paused) return
    const p = cssToCanvas(e)
    if (!p) return
    setDrag(p)
  }

  const onPointerUp = (e: React.PointerEvent) => {
    if (!drag || paused) {
      setDrag(null)
      return
    }
    e.currentTarget.releasePointerCapture(e.pointerId)
    // 드래그 거리(=파워), 방향(=발사 반대)
    const dx = drag.x - BOW_X
    const dy = drag.y - BOW_Y
    const dist = Math.hypot(dx, dy)
    if (dist < MIN_DRAG_DIST) {
      setDrag(null)
      return
    }
    const power = Math.min(MAX_DRAG_DIST, dist) / MAX_DRAG_DIST   // 0~1
    // 발사 방향: 드래그 반대
    const angle = Math.atan2(-dy, -dx)
    const speed = ARROW_SPEED_MAX * power
    arrowsRef.current.push({
      id: arrowIdRef.current++,
      x: BOW_X, y: BOW_Y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: ARROW_LIFETIME,
      hitTargetId: null,
    })
    playReleaseSfx()
    setDrag(null)
  }

  // 게임 루프 — 화살 위치 갱신 + 충돌 + render
  useEffect(() => {
    let raf = 0
    let prevTs: number | null = null

    const loop = (ts: number) => {
      const dt = prevTs == null ? 0 : Math.min(0.05, (ts - prevTs) / 1000)
      prevTs = ts

      if (!paused) {
        updateArrows(dt)
        checkCollisions()
      }
      render()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused])

  function updateArrows(dt: number) {
    const arr = arrowsRef.current
    for (const a of arr) {
      if (a.hitTargetId !== null) continue   // 박힌 화살은 정지
      a.vy += ARROW_GRAVITY * dt
      a.x += a.vx * dt
      a.y += a.vy * dt
      a.life -= dt
    }
    // life 끝났거나 화면 밖 → 정리
    arrowsRef.current = arr.filter((a) => {
      if (a.hitTargetId !== null) return a.life > -0.6   // 박힌 후 0.6s 잔존
      return a.life > 0 && a.x > -50 && a.x < CANVAS_W + 50 && a.y < CANVAS_H + 50
    })
  }

  function activeTargets(): TargetSpawn[] {
    return sequence.filter(
      (s) => elapsedMs >= s.spawnAt && elapsedMs < s.despawnAt && !consumedRef.current.has(s.id),
    )
  }

  function checkCollisions() {
    const targets = activeTargets()
    for (const a of arrowsRef.current) {
      if (a.hitTargetId !== null) continue
      for (const t of targets) {
        const tx = targetCurrentX(t, elapsedMs)
        const dx = a.x - tx
        const dy = a.y - t.cy
        const d = Math.hypot(dx, dy)
        if (d <= t.radius) {
          // ring 계산: 중심 기준 d / radius * RING_COUNT
          const ringIdx = Math.min(TARGET_RING_COUNT - 1, Math.floor((d / t.radius) * TARGET_RING_COUNT))
          const score = ringScore(ringIdx)
          comboRef.current += 1
          const mult = Math.min(COMBO_MULTIPLIER_CAP, 1 + (comboRef.current - 1) * COMBO_MULTIPLIER_STEP)
          totalScoreRef.current += Math.round(score * mult)
          consumedRef.current.add(t.id)
          a.hitTargetId = t.id
          a.life = 0   // 잔존만
          playHitSfx()
          onScoreChange(totalScoreRef.current, comboRef.current)
          break
        }
      }
    }
    // miss 감지: 표적이 despawn했고 명중 안 됐으면 콤보 깨짐 (한 번만)
    for (const t of sequence) {
      if (elapsedMs >= t.despawnAt && !consumedRef.current.has(t.id) && !missedRef.current.has(t.id)) {
        missedRef.current.add(t.id)
        if (comboRef.current > 0) {
          comboRef.current = 0
          playMissSfx()
          onScoreChange(totalScoreRef.current, 0)
        }
      }
    }
  }

  function render() {
    const c = canvasRef.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    // 배경
    const bgImg = imgsRef.current.bg
    if (bgImg.complete && bgImg.naturalWidth > 0) {
      ctx.drawImage(bgImg, 0, 0, CANVAS_W, CANVAS_H)
    } else {
      // fallback gradient (papyrus → dark)
      const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H)
      g.addColorStop(0, '#3a2818')
      g.addColorStop(1, '#0e0604')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)
    }

    // 표적
    for (const t of activeTargets()) {
      const tx = targetCurrentX(t, elapsedMs)
      drawTarget(ctx, tx, t.cy, t.radius)
    }

    // 화살
    drawArrows(ctx)

    // 활 (드래그 중이면 시위 당김 시각)
    drawBow(ctx)

    // 드래그 궤적 가이드 (선택적 — 옅게)
    if (drag) drawDragGuide(ctx)
  }

  function drawTarget(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
    const targetImg = imgsRef.current.target
    if (targetImg.complete && targetImg.naturalWidth > 0) {
      ctx.drawImage(targetImg, x - r, y - r, r * 2, r * 2)
      return
    }
    // fallback: 동심원 10ring
    for (let i = 0; i < TARGET_RING_COUNT; i++) {
      const ringR = r * (1 - i / TARGET_RING_COUNT)
      ctx.beginPath()
      ctx.arc(x, y, ringR, 0, Math.PI * 2)
      ctx.fillStyle = RING_COLORS[i] ?? '#888'
      ctx.fill()
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'
      ctx.lineWidth = 0.5
      ctx.stroke()
    }
    // 정중앙 mini
    ctx.beginPath()
    ctx.arc(x, y, Math.max(2, r * 0.06), 0, Math.PI * 2)
    ctx.fillStyle = COLOR.ink
    ctx.fill()
  }

  function drawArrows(ctx: CanvasRenderingContext2D) {
    const arrowImg = imgsRef.current.arrow
    for (const a of arrowsRef.current) {
      const angle = Math.atan2(a.vy, a.vx)
      ctx.save()
      ctx.translate(a.x, a.y)
      ctx.rotate(angle)
      if (arrowImg.complete && arrowImg.naturalWidth > 0) {
        ctx.drawImage(arrowImg, -ARROW_LENGTH * 0.85, -ARROW_LENGTH * 0.18, ARROW_LENGTH, ARROW_LENGTH * 0.36)
      } else {
        // fallback: 단순 선
        ctx.strokeStyle = COLOR.ink
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(-ARROW_LENGTH, 0)
        ctx.lineTo(0, 0)
        ctx.stroke()
        // 깃
        ctx.fillStyle = COLOR.gold
        ctx.beginPath()
        ctx.moveTo(-ARROW_LENGTH, -3)
        ctx.lineTo(-ARROW_LENGTH + 6, 0)
        ctx.lineTo(-ARROW_LENGTH, 3)
        ctx.closePath()
        ctx.fill()
        // 촉
        ctx.fillStyle = COLOR.gold
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(-5, -3)
        ctx.lineTo(-5, 3)
        ctx.closePath()
        ctx.fill()
      }
      ctx.restore()
    }
  }

  function drawBow(ctx: CanvasRenderingContext2D) {
    const bowImg = imgsRef.current.bow
    if (bowImg.complete && bowImg.naturalWidth > 0) {
      ctx.drawImage(bowImg, BOW_X - BOW_RADIUS, BOW_Y - BOW_RADIUS * 1.6, BOW_RADIUS * 2, BOW_RADIUS * 3.2)
    } else {
      // fallback: 단순 호 + 시위
      ctx.strokeStyle = COLOR.gold
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.arc(BOW_X, BOW_Y, BOW_RADIUS * 1.4, -Math.PI * 0.45, Math.PI * 0.45, false)
      ctx.stroke()
    }
    // 활시위 (드래그 시 휘게)
    ctx.strokeStyle = 'rgba(245,223,166,0.85)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    if (drag) {
      ctx.moveTo(BOW_X, BOW_Y - BOW_RADIUS)
      ctx.lineTo(drag.x, drag.y)
      ctx.lineTo(BOW_X, BOW_Y + BOW_RADIUS)
    } else {
      ctx.moveTo(BOW_X, BOW_Y - BOW_RADIUS)
      ctx.lineTo(BOW_X + 4, BOW_Y)
      ctx.lineTo(BOW_X, BOW_Y + BOW_RADIUS)
    }
    ctx.stroke()
  }

  function drawDragGuide(ctx: CanvasRenderingContext2D) {
    if (!drag) return
    // 발사 벡터 미리보기 (반대 방향, 짧게)
    const dx = drag.x - BOW_X
    const dy = drag.y - BOW_Y
    const dist = Math.min(MAX_DRAG_DIST, Math.hypot(dx, dy))
    const power = dist / MAX_DRAG_DIST
    const angle = Math.atan2(-dy, -dx)
    const len = 80 + power * 120
    const ex = BOW_X + Math.cos(angle) * len
    const ey = BOW_Y + Math.sin(angle) * len
    ctx.save()
    ctx.strokeStyle = `rgba(255,216,107,${0.4 + power * 0.4})`
    ctx.lineWidth = 2
    ctx.setLineDash([6, 6])
    ctx.beginPath()
    ctx.moveTo(BOW_X, BOW_Y)
    ctx.lineTo(ex, ey)
    ctx.stroke()
    ctx.setLineDash([])
    // 파워 텍스트
    ctx.font = `700 14px ${FONT_NUMERIC}`
    ctx.fillStyle = COLOR.goldHi
    ctx.textAlign = 'center'
    ctx.fillText(`${Math.round(power * 100)}%`, BOW_X, BOW_Y - BOW_RADIUS - 8)
    ctx.restore()
  }

  return (
    <canvas
      ref={canvasRef}
      width={CANVAS_W}
      height={CANVAS_H}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{
        width: '100%', height: '100%',
        display: 'block',
        cursor: paused ? 'default' : 'crosshair',
        touchAction: 'none',
        userSelect: 'none',
      }}
    />
  )
}

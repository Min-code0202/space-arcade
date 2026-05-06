import { useEffect, useMemo, useRef, useState } from 'react'
import { RA_FALL_ASSETS } from '../assets'
import { COLOR, RING_COLORS, FONT_NUMERIC, FONT_DISPLAY } from '../tokens'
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
  onScoreChange: (totalScore: number, combo: number) => void
}

interface Arrow {
  id: number
  x: number; y: number
  vx: number; vy: number
  life: number
  hitTargetId: number | null
  /** 비행 trail — 마지막 N 위치 (가독성 + 잔상) */
  trail: { x: number; y: number }[]
  /** 명중 시 점수 popup용 — 화면에 잠깐 떠오름 */
  popupScore?: number
  popupT?: number
}

const ARROW_TRAIL_LEN = 14

// 카메라 — 카메라가 화살 따라가는 cinematic.
// stage = ('idle': 대기, 'flying': 화살 추적, 'hit-pause': 명중 정지, 'return': 복귀)
type CameraStage = 'idle' | 'flying' | 'hit' | 'return'
interface Camera {
  stage: CameraStage
  // 현재 transform (pan + zoom)
  cx: number; cy: number      // 카메라 중심 (화면에 보일 좌표)
  zoom: number
  // 추적 대상 화살 id
  followId: number | null
  // hit-pause 잔여 시간
  pauseT: number
}

const ZOOM_FOLLOW = 1.6        // 화살 추적 시 zoom
const ZOOM_IDLE   = 1.0
const HIT_PAUSE_S = 0.45       // 명중 시 정지 시간
const CAM_LERP    = 8          // 카메라 보간 속도 (1/s 비율)

/**
 * 활쏘기 캔버스.
 * - 좌측 활(고정) 위에서 mousedown → 시위 당김 (방향 = 발사 반대, 거리 = 파워)
 * - 발사 시 카메라가 화살 따라감 (zoom in + pan), 명중 또는 화면 밖 시 복귀
 * - 활시위는 활 자산과 별도로 그림 (위 nock → 화살 끝/시위 잡힘 → 아래 nock V자)
 * - mouseup 후 0.1초 시위 진동
 * - 드래그 가이드: 점선 발사 궤적 (포물선 시뮬) + 각도(°) + 파워 바
 */
export function BowGame({ seed, paused, elapsedMs, onScoreChange }: BowGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const sequence = useMemo(() => buildTargetSequence(seed), [seed])

  const arrowsRef = useRef<Arrow[]>([])
  const arrowIdRef = useRef(1)
  const consumedRef = useRef<Set<number>>(new Set())
  const missedRef = useRef<Set<number>>(new Set())
  const totalScoreRef = useRef(0)
  const comboRef = useRef(0)
  // 시위 진동 — mouseup 후 잔여 시간(s)
  const stringSnapTRef = useRef(0)

  // 카메라 ref (리렌더 trigger 없이 RAF에서만 갱신)
  const camRef = useRef<Camera>({
    stage: 'idle', cx: CANVAS_W / 2, cy: CANVAS_H / 2, zoom: ZOOM_IDLE,
    followId: null, pauseT: 0,
  })

  // drag 시작점 ref + 현재 가상 위치 state. 화면 어디서든 mousedown 가능 — 시작점을
  // BOW_X/Y로 매핑하고 이후 마우스 이동 delta를 활 기준으로 가상 마우스 위치 계산.
  // (Stickman Archer 스타일: 활은 가만히, drag delta가 가이드의 발사 vector를 결정)
  const dragStartRef = useRef<{ mx: number; my: number } | null>(null)
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)

  const imgsRef = useRef<{ bg: HTMLImageElement; bow: HTMLImageElement; arrow: HTMLImageElement; target: HTMLImageElement }>({
    bg: new Image(), bow: new Image(), arrow: new Image(), target: new Image(),
  })
  useEffect(() => {
    imgsRef.current.bg.src = RA_FALL_ASSETS.bg
    imgsRef.current.bow.src = RA_FALL_ASSETS.bow
    imgsRef.current.arrow.src = RA_FALL_ASSETS.arrow
    imgsRef.current.target.src = RA_FALL_ASSETS.target
  }, [])

  // CSS → canvas 좌표 (단, 카메라 transform 없이 raw — 드래그 입력은 화면 픽셀 기준)
  const cssToCanvas = (e: React.PointerEvent) => {
    const c = canvasRef.current
    if (!c) return null
    const r = c.getBoundingClientRect()
    return {
      x: ((e.clientX - r.left) / r.width) * CANVAS_W,
      y: ((e.clientY - r.top) / r.height) * CANVAS_H,
    }
  }

  // 입력 — 화면 어디서든 mousedown 가능. 시작점을 ref에 저장하고
  // 이후 delta를 활 기준으로 가상 마우스 위치 계산 (활은 가만히).
  const onPointerDown = (e: React.PointerEvent) => {
    if (paused || camRef.current.stage !== 'idle') return
    const p = cssToCanvas(e)
    if (!p) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragStartRef.current = { mx: p.x, my: p.y }
    setDrag({ x: BOW_X, y: BOW_Y })   // 초기 delta=0 → 시위 안 당김 상태
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag || paused || !dragStartRef.current) return
    const p = cssToCanvas(e)
    if (!p) return
    const dx = p.x - dragStartRef.current.mx
    const dy = p.y - dragStartRef.current.my
    setDrag({ x: BOW_X + dx, y: BOW_Y + dy })
  }

  const onPointerUp = (e: React.PointerEvent) => {
    if (!drag || paused) {
      setDrag(null)
      dragStartRef.current = null
      return
    }
    e.currentTarget.releasePointerCapture(e.pointerId)
    const dx = drag.x - BOW_X
    const dy = drag.y - BOW_Y
    const dist = Math.hypot(dx, dy)
    if (dist < MIN_DRAG_DIST) {
      setDrag(null)
      dragStartRef.current = null
      return
    }
    const power = Math.min(MAX_DRAG_DIST, dist) / MAX_DRAG_DIST
    const angle = Math.atan2(-dy, -dx)
    const speed = ARROW_SPEED_MAX * power
    const id = arrowIdRef.current++
    arrowsRef.current.push({
      id,
      x: BOW_X, y: BOW_Y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: ARROW_LIFETIME,
      hitTargetId: null,
      trail: [],
    })
    // 시위 진동 + 카메라 follow 개시
    stringSnapTRef.current = 0.18
    camRef.current = {
      ...camRef.current,
      stage: 'flying',
      followId: id,
      pauseT: 0,
    }
    playReleaseSfx()
    setDrag(null)
    dragStartRef.current = null
  }

  // RAF 루프
  useEffect(() => {
    let raf = 0
    let prev: number | null = null
    const loop = (ts: number) => {
      const dt = prev == null ? 0 : Math.min(0.05, (ts - prev) / 1000)
      prev = ts
      if (!paused) {
        updateArrows(dt)
        checkCollisions()
        updateCamera(dt)
        if (stringSnapTRef.current > 0) stringSnapTRef.current = Math.max(0, stringSnapTRef.current - dt)
      }
      render()
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused])

  function updateArrows(dt: number) {
    const cam = camRef.current
    const dtArrow = cam.stage === 'hit' ? 0 : dt
    const arr = arrowsRef.current
    for (const a of arr) {
      if (a.hitTargetId !== null) {
        if (a.popupT !== undefined) a.popupT = Math.max(0, a.popupT - dt)
        continue
      }
      // trail 갱신 (비행 잔상)
      a.trail.push({ x: a.x, y: a.y })
      if (a.trail.length > ARROW_TRAIL_LEN) a.trail.shift()
      a.vy += ARROW_GRAVITY * dtArrow
      a.x += a.vx * dtArrow
      a.y += a.vy * dtArrow
      a.life -= dtArrow
    }
    arrowsRef.current = arr.filter((a) => {
      if (a.hitTargetId !== null) return (a.popupT ?? 0) > -0.3 && a.life > -1.2
      return a.life > 0 && a.x > -100 && a.x < CANVAS_W + 200 && a.y < CANVAS_H + 200
    })
  }

  // segment(p0 → p1) vs circle(c, r) 충돌 — 화살이 한 프레임에 표적 통과해도 잡힘.
  // 반환: 충돌점까지 a → b 간 비율 t∈[0,1] 또는 -1 (미충돌).
  // 충돌점에서 표적 중심까지 거리도 같이 반환해 ring 점수 계산.
  function segCircleHit(
    ax: number, ay: number, bx: number, by: number,
    cx: number, cy: number, r: number,
  ): { t: number; dist: number } | null {
    const dx = bx - ax, dy = by - ay
    const fx = ax - cx, fy = ay - cy
    const A = dx * dx + dy * dy
    if (A === 0) {
      const d0 = Math.hypot(fx, fy)
      return d0 <= r ? { t: 0, dist: d0 } : null
    }
    const B = 2 * (fx * dx + fy * dy)
    const C = fx * fx + fy * fy - r * r
    const disc = B * B - 4 * A * C
    if (disc < 0) return null
    const sq = Math.sqrt(disc)
    const t1 = (-B - sq) / (2 * A)
    const t2 = (-B + sq) / (2 * A)
    // 가장 빠른 진입점 (segment 내 0~1)
    const t = t1 >= 0 && t1 <= 1 ? t1 : t2 >= 0 && t2 <= 1 ? t2 : -1
    if (t < 0) return null
    const hx = ax + dx * t
    const hy = ay + dy * t
    const dist = Math.hypot(hx - cx, hy - cy)
    return { t, dist }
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
      // 이전 위치 (trail 마지막 직전) → 현재 위치 segment로 swept collision.
      // 이 프레임에 표적을 통과해도 잡힘.
      const prev = a.trail[a.trail.length - 1] ?? { x: a.x, y: a.y }
      let bestT = Infinity
      let bestTarget: TargetSpawn | null = null
      let bestDist = 0
      let bestHX = a.x, bestHY = a.y
      for (const t of targets) {
        const tx = targetCurrentX(t, elapsedMs)
        const hit = segCircleHit(prev.x, prev.y, a.x, a.y, tx, t.cy, t.radius)
        if (hit && hit.t < bestT) {
          bestT = hit.t
          bestTarget = t
          bestDist = hit.dist
          bestHX = prev.x + (a.x - prev.x) * hit.t
          bestHY = prev.y + (a.y - prev.y) * hit.t
        }
      }
      if (bestTarget) {
        const ringIdx = Math.min(TARGET_RING_COUNT - 1, Math.floor((bestDist / bestTarget.radius) * TARGET_RING_COUNT))
        const score = ringScore(ringIdx)
        comboRef.current += 1
        const mult = Math.min(COMBO_MULTIPLIER_CAP, 1 + (comboRef.current - 1) * COMBO_MULTIPLIER_STEP)
        const gained = Math.round(score * mult)
        totalScoreRef.current += gained
        consumedRef.current.add(bestTarget.id)
        a.hitTargetId = bestTarget.id
        // 화살을 충돌점에 박힘 (지나친 위치 X)
        a.x = bestHX; a.y = bestHY
        a.life = 0
        a.popupScore = gained
        a.popupT = 0.9
        playHitSfx()
        onScoreChange(totalScoreRef.current, comboRef.current)
        camRef.current = { ...camRef.current, stage: 'hit', pauseT: HIT_PAUSE_S }
      }
    }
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

  function updateCamera(dt: number) {
    const cam = camRef.current
    if (cam.stage === 'hit') {
      cam.pauseT -= dt
      if (cam.pauseT <= 0) {
        cam.stage = 'return'
      }
      return
    }
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t
    const t = Math.min(1, dt * CAM_LERP)
    if (cam.stage === 'flying') {
      // 추적 화살 찾기
      const arrow = arrowsRef.current.find((a) => a.id === cam.followId && a.hitTargetId === null)
      if (!arrow) {
        // 화살이 사라짐 → 복귀
        cam.stage = 'return'
        return
      }
      const tx = arrow.x
      const ty = arrow.y
      cam.cx = lerp(cam.cx, tx, t)
      cam.cy = lerp(cam.cy, ty, t)
      cam.zoom = lerp(cam.zoom, ZOOM_FOLLOW, t)
    } else if (cam.stage === 'return') {
      cam.cx = lerp(cam.cx, CANVAS_W / 2, t)
      cam.cy = lerp(cam.cy, CANVAS_H / 2, t)
      cam.zoom = lerp(cam.zoom, ZOOM_IDLE, t)
      // 거의 복귀하면 idle
      if (
        Math.abs(cam.cx - CANVAS_W / 2) < 2 &&
        Math.abs(cam.cy - CANVAS_H / 2) < 2 &&
        Math.abs(cam.zoom - ZOOM_IDLE) < 0.02
      ) {
        cam.stage = 'idle'
        cam.followId = null
        cam.cx = CANVAS_W / 2; cam.cy = CANVAS_H / 2; cam.zoom = ZOOM_IDLE
      }
    }
  }

  function applyCamera(ctx: CanvasRenderingContext2D) {
    const cam = camRef.current
    // canvas 중심을 카메라 중심에 맞춰 zoom
    ctx.translate(CANVAS_W / 2, CANVAS_H / 2)
    ctx.scale(cam.zoom, cam.zoom)
    ctx.translate(-cam.cx, -cam.cy)
  }

  function render() {
    const c = canvasRef.current
    if (!c) return
    const ctx = c.getContext('2d')
    if (!ctx) return

    // 배경 (카메라 적용 X — 풀 캔버스)
    const bg = imgsRef.current.bg
    if (bg.complete && bg.naturalWidth > 0) {
      ctx.drawImage(bg, 0, 0, CANVAS_W, CANVAS_H)
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H)
      g.addColorStop(0, '#3a2818')
      g.addColorStop(1, '#0e0604')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)
    }

    // 카메라 transform 적용 — 표적/화살/활/시위 모두 영향
    ctx.save()
    applyCamera(ctx)

    for (const t of activeTargets()) {
      const tx = targetCurrentX(t, elapsedMs)
      drawTarget(ctx, tx, t.cy, t.radius)
    }
    drawArrows(ctx)
    drawBow(ctx)
    if (drag) drawDragGuide(ctx)
    drawScorePopups(ctx)

    ctx.restore()
  }

  function drawTarget(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
    const targetImg = imgsRef.current.target
    if (targetImg.complete && targetImg.naturalWidth > 0) {
      ctx.drawImage(targetImg, x - r, y - r, r * 2, r * 2)
      return
    }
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
    ctx.beginPath()
    ctx.arc(x, y, Math.max(2, r * 0.06), 0, Math.PI * 2)
    ctx.fillStyle = COLOR.ink
    ctx.fill()
  }

  function drawArrows(ctx: CanvasRenderingContext2D) {
    const arrowImg = imgsRef.current.arrow
    // trail (비행 잔상) — 비행 중 화살만, 옅은 골드 라인.
    ctx.save()
    ctx.lineCap = 'round'
    for (const a of arrowsRef.current) {
      if (a.hitTargetId !== null || a.trail.length < 2) continue
      for (let i = 1; i < a.trail.length; i++) {
        const p0 = a.trail[i - 1]
        const p1 = a.trail[i]
        const t = i / a.trail.length
        ctx.strokeStyle = `rgba(255,216,107,${t * 0.55})`
        ctx.lineWidth = 1 + t * 2.2
        ctx.beginPath()
        ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y)
        ctx.stroke()
      }
      // trail 끝 → 현재 위치
      const last = a.trail[a.trail.length - 1]
      ctx.strokeStyle = 'rgba(255,216,107,0.7)'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(last.x, last.y); ctx.lineTo(a.x, a.y)
      ctx.stroke()
    }
    ctx.restore()

    for (const a of arrowsRef.current) {
      const angle = Math.atan2(a.vy, a.vx)
      ctx.save()
      ctx.translate(a.x, a.y)
      ctx.rotate(angle)
      if (arrowImg.complete && arrowImg.naturalWidth > 0) {
        ctx.drawImage(arrowImg, -ARROW_LENGTH * 0.85, -ARROW_LENGTH * 0.18, ARROW_LENGTH, ARROW_LENGTH * 0.36)
      } else {
        ctx.strokeStyle = COLOR.ink
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(-ARROW_LENGTH, 0); ctx.lineTo(0, 0)
        ctx.stroke()
        ctx.fillStyle = COLOR.gold
        ctx.beginPath()
        ctx.moveTo(-ARROW_LENGTH, -3); ctx.lineTo(-ARROW_LENGTH + 6, 0); ctx.lineTo(-ARROW_LENGTH, 3); ctx.closePath()
        ctx.fill()
        ctx.beginPath()
        ctx.moveTo(0, 0); ctx.lineTo(-5, -3); ctx.lineTo(-5, 3); ctx.closePath()
        ctx.fill()
      }
      ctx.restore()
    }
  }

  function drawBow(ctx: CanvasRenderingContext2D) {
    const bowImg = imgsRef.current.bow
    const arrowImg = imgsRef.current.arrow
    // 활 본체 — fallback도 또렷하게 (큰 호 + 두 nock 점)
    if (bowImg.complete && bowImg.naturalWidth > 0) {
      ctx.drawImage(bowImg, BOW_X - BOW_RADIUS, BOW_Y - BOW_RADIUS * 1.6, BOW_RADIUS * 2, BOW_RADIUS * 3.2)
    } else {
      // 외곽 그림자
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'
      ctx.lineWidth = 8
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.arc(BOW_X, BOW_Y, BOW_RADIUS * 1.5, -Math.PI * 0.5, Math.PI * 0.5, false)
      ctx.stroke()
      // 본체
      ctx.strokeStyle = COLOR.gold
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.arc(BOW_X, BOW_Y, BOW_RADIUS * 1.5, -Math.PI * 0.5, Math.PI * 0.5, false)
      ctx.stroke()
      // 노크 점 (위/아래 끝)
      ctx.fillStyle = COLOR.ink
      ctx.beginPath(); ctx.arc(BOW_X, BOW_Y - BOW_RADIUS * 1.5, 3, 0, Math.PI * 2); ctx.fill()
      ctx.beginPath(); ctx.arc(BOW_X, BOW_Y + BOW_RADIUS * 1.5, 3, 0, Math.PI * 2); ctx.fill()
    }

    // 활시위 — 또렷하게 (line width 2.8 + glow)
    const nockTopY = BOW_Y - BOW_RADIUS * 1.5
    const nockBotY = BOW_Y + BOW_RADIUS * 1.5
    let pullX = BOW_X + 2
    let pullY = BOW_Y
    if (drag) {
      pullX = drag.x; pullY = drag.y
    } else if (stringSnapTRef.current > 0) {
      const t = stringSnapTRef.current
      const wobble = Math.sin(t * 80) * 4 * (t / 0.18)
      pullX = BOW_X + wobble
      pullY = BOW_Y
    }
    ctx.save()
    // 시위 glow (어두운 외곽)
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(BOW_X, nockTopY); ctx.lineTo(pullX, pullY); ctx.lineTo(BOW_X, nockBotY)
    ctx.stroke()
    // 시위 본선 (밝은 papyrus)
    ctx.strokeStyle = '#f5dfa6'
    ctx.lineWidth = 2.2
    ctx.beginPath()
    ctx.moveTo(BOW_X, nockTopY); ctx.lineTo(pullX, pullY); ctx.lineTo(BOW_X, nockBotY)
    ctx.stroke()
    ctx.restore()

    // 노킹된 화살 (대기 중 / drag 중) — 시위 잡힌 점에서 활 앞쪽으로 향함
    if (camRef.current.stage === 'idle' && stringSnapTRef.current <= 0) {
      // 발사 가능 상태 (다음 발사 화살)
      const noWidth = ARROW_LENGTH
      const noHeight = ARROW_LENGTH * 0.36
      // 노킹 화살 위치/각도: 시위 잡힌 점 → 활 정면 (+x 방향)
      const ang = drag ? Math.atan2(-(drag.y - BOW_Y), -(drag.x - BOW_X)) : 0
      ctx.save()
      ctx.translate(pullX, pullY)
      ctx.rotate(ang)
      ctx.globalAlpha = 0.95
      if (arrowImg.complete && arrowImg.naturalWidth > 0) {
        // 노크가 시위에 박혀있고 촉이 활 정면을 향함
        ctx.drawImage(arrowImg, -noWidth * 0.15, -noHeight / 2, noWidth, noHeight)
      } else {
        ctx.strokeStyle = COLOR.ink
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.moveTo(0, 0); ctx.lineTo(noWidth * 0.85, 0)
        ctx.stroke()
        ctx.fillStyle = COLOR.gold
        ctx.beginPath()
        ctx.moveTo(noWidth * 0.85, 0); ctx.lineTo(noWidth * 0.85 - 5, -3); ctx.lineTo(noWidth * 0.85 - 5, 3); ctx.closePath()
        ctx.fill()
      }
      ctx.restore()
    }
  }

  function drawDragGuide(ctx: CanvasRenderingContext2D) {
    if (!drag) return
    const dx = drag.x - BOW_X
    const dy = drag.y - BOW_Y
    const dist = Math.min(MAX_DRAG_DIST, Math.hypot(dx, dy))
    const power = dist / MAX_DRAG_DIST
    const angle = Math.atan2(-dy, -dx)

    // ── 1. 드래그 직선 (활 → 마우스, 시위 당김 표시) ──
    // 굵은 골드 라인 + 외곽 그림자 → 또렷이 보이게.
    ctx.save()
    ctx.lineCap = 'round'
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'
    ctx.lineWidth = 6
    ctx.beginPath(); ctx.moveTo(BOW_X, BOW_Y); ctx.lineTo(drag.x, drag.y); ctx.stroke()
    ctx.strokeStyle = COLOR.goldHi
    ctx.lineWidth = 3
    ctx.beginPath(); ctx.moveTo(BOW_X, BOW_Y); ctx.lineTo(drag.x, drag.y); ctx.stroke()
    ctx.restore()

    // ── 2. 마우스 커서 위치 marker (당김 끝 점) ──
    ctx.save()
    ctx.fillStyle = COLOR.goldHi
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'
    ctx.lineWidth = 2
    ctx.beginPath(); ctx.arc(drag.x, drag.y, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    ctx.restore()

    // ── 3. 발사 방향 직선 (Stickman Archer 스타일 — 화면 가로지르는 긴 직선) ──
    // 파워에 따라 길이 240~640px → 화면(960×540)에서 또렷이 보임.
    const len = 240 + power * 400
    const ex = BOW_X + Math.cos(angle) * len
    const ey = BOW_Y + Math.sin(angle) * len
    ctx.save()
    ctx.lineCap = 'round'
    // 직선 그림자 (어두운 외곽)
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'
    ctx.lineWidth = 6
    ctx.beginPath(); ctx.moveTo(BOW_X, BOW_Y); ctx.lineTo(ex, ey); ctx.stroke()
    // 직선 본선 (골드)
    ctx.strokeStyle = `rgba(255,216,107,${0.8 + power * 0.2})`
    ctx.lineWidth = 3.5
    ctx.beginPath(); ctx.moveTo(BOW_X, BOW_Y); ctx.lineTo(ex, ey); ctx.stroke()
    // 화살촉 (방향)
    ctx.fillStyle = COLOR.goldHi
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'
    ctx.lineWidth = 1.5
    ctx.translate(ex, ey)
    ctx.rotate(angle)
    ctx.beginPath()
    ctx.moveTo(0, 0); ctx.lineTo(-18, -9); ctx.lineTo(-18, 9); ctx.closePath()
    ctx.fill(); ctx.stroke()
    ctx.restore()

    // ── 4. 출발 지점 marker (활 위치 — 화살이 여기서 발사됨) ──
    ctx.save()
    ctx.strokeStyle = 'rgba(255,216,107,0.85)'
    ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.arc(BOW_X, BOW_Y, 9, 0, Math.PI * 2); ctx.stroke()
    ctx.fillStyle = COLOR.goldHi
    ctx.beginPath(); ctx.arc(BOW_X, BOW_Y, 3, 0, Math.PI * 2); ctx.fill()
    ctx.restore()

    // ── 5. 각도 표시 (수평 기준 호) ──
    const angleDeg = Math.round((-angle * 180) / Math.PI)
    ctx.save()
    ctx.strokeStyle = 'rgba(255,216,107,0.55)'
    ctx.lineWidth = 1.5
    ctx.setLineDash([3, 3])
    ctx.beginPath(); ctx.moveTo(BOW_X, BOW_Y); ctx.lineTo(BOW_X + 40, BOW_Y); ctx.stroke()
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.arc(BOW_X, BOW_Y, 26, 0, -angle, angle < 0)
    ctx.stroke()
    ctx.restore()

    // 텍스트 패널 (활 위쪽) — 각도 + 파워
    const panelX = BOW_X
    const panelY = BOW_Y - BOW_RADIUS * 1.6 - 8
    ctx.save()
    ctx.translate(panelX, panelY)
    ctx.fillStyle = 'rgba(20,12,4,0.85)'
    ctx.strokeStyle = 'rgba(212,170,90,0.7)'
    ctx.lineWidth = 1
    const panelW = 120, panelH = 38
    ctx.fillRect(-panelW / 2, -panelH, panelW, panelH)
    ctx.strokeRect(-panelW / 2, -panelH, panelW, panelH)
    ctx.fillStyle = COLOR.goldHi
    ctx.font = `700 14px ${FONT_NUMERIC}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(`${angleDeg}°`, -panelW / 4, -panelH / 2 - 3)
    ctx.fillStyle = COLOR.papyrusHi
    ctx.font = `700 14px ${FONT_NUMERIC}`
    ctx.fillText(`${Math.round(power * 100)}%`, panelW / 4, -panelH / 2 - 3)
    ctx.fillStyle = 'rgba(212,170,90,0.6)'
    ctx.font = `9px ${FONT_DISPLAY}`
    ctx.fillText('각도', -panelW / 4, -panelH + 8)
    ctx.fillText('파워', panelW / 4, -panelH + 8)

    // 파워 바 (패널 하단)
    const barY = -8
    ctx.fillStyle = 'rgba(60,30,12,0.6)'
    ctx.fillRect(-panelW / 2 + 6, barY, panelW - 12, 4)
    const barColor = power < 0.4 ? COLOR.papyrus : power < 0.75 ? COLOR.gold : COLOR.goldHi
    ctx.fillStyle = barColor
    ctx.fillRect(-panelW / 2 + 6, barY, (panelW - 12) * power, 4)
    ctx.restore()
  }

  function drawScorePopups(ctx: CanvasRenderingContext2D) {
    for (const a of arrowsRef.current) {
      if (a.popupScore === undefined || a.popupT === undefined || a.popupT <= 0) continue
      const t = a.popupT / 0.9
      const offsetY = -30 - (1 - t) * 36
      const alpha = Math.min(1, t * 1.6)
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.font = `900 24px ${FONT_NUMERIC}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineWidth = 4
      ctx.lineJoin = 'round'
      ctx.strokeStyle = 'rgba(0,0,0,0.92)'
      ctx.strokeText(`+${a.popupScore}`, a.x, a.y + offsetY)
      ctx.shadowColor = 'rgba(0,0,0,0.7)'
      ctx.shadowBlur = 8
      ctx.fillStyle = a.popupScore >= 9 ? COLOR.goldHi : a.popupScore >= 6 ? COLOR.gold : COLOR.papyrus
      ctx.fillText(`+${a.popupScore}`, a.x, a.y + offsetY)
      ctx.restore()
    }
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

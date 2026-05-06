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
  /** 명중 시 점수 popup용 — 화면에 잠깐 떠오름 */
  popupScore?: number
  popupT?: number    // popup 잔여 시간 (s)
}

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

  // 입력
  const onPointerDown = (e: React.PointerEvent) => {
    if (paused || camRef.current.stage !== 'idle') return  // 카메라 추적 중엔 새 발사 X
    const p = cssToCanvas(e)
    if (!p) return
    const dx = p.x - BOW_X, dy = p.y - BOW_Y
    if (Math.sqrt(dx * dx + dy * dy) > BOW_RADIUS * 2.4) return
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
    const dx = drag.x - BOW_X
    const dy = drag.y - BOW_Y
    const dist = Math.hypot(dx, dy)
    if (dist < MIN_DRAG_DIST) {
      setDrag(null)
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
    // 카메라 hit-pause 동안 화살 정지 (cinematic)
    const dtArrow = cam.stage === 'hit' ? 0 : dt
    const arr = arrowsRef.current
    for (const a of arr) {
      if (a.hitTargetId !== null) {
        if (a.popupT !== undefined) a.popupT = Math.max(0, a.popupT - dt)
        continue
      }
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
          const ringIdx = Math.min(TARGET_RING_COUNT - 1, Math.floor((d / t.radius) * TARGET_RING_COUNT))
          const score = ringScore(ringIdx)
          comboRef.current += 1
          const mult = Math.min(COMBO_MULTIPLIER_CAP, 1 + (comboRef.current - 1) * COMBO_MULTIPLIER_STEP)
          const gained = Math.round(score * mult)
          totalScoreRef.current += gained
          consumedRef.current.add(t.id)
          a.hitTargetId = t.id
          a.life = 0
          a.popupScore = gained
          a.popupT = 0.9
          playHitSfx()
          onScoreChange(totalScoreRef.current, comboRef.current)
          // 카메라: 명중 → hit-pause → return
          camRef.current = {
            ...camRef.current,
            stage: 'hit',
            pauseT: HIT_PAUSE_S,
          }
          break
        }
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
    for (const a of arrowsRef.current) {
      const angle = a.hitTargetId !== null
        ? Math.atan2(a.vy, a.vx) // 박힌 각도 유지
        : Math.atan2(a.vy, a.vx)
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
    // 활 본체
    if (bowImg.complete && bowImg.naturalWidth > 0) {
      ctx.drawImage(bowImg, BOW_X - BOW_RADIUS, BOW_Y - BOW_RADIUS * 1.6, BOW_RADIUS * 2, BOW_RADIUS * 3.2)
    } else {
      ctx.strokeStyle = COLOR.gold
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.arc(BOW_X, BOW_Y, BOW_RADIUS * 1.4, -Math.PI * 0.45, Math.PI * 0.45, false)
      ctx.stroke()
    }

    // 활시위 — bow 자산과 별개로 항상 그림. drag 중이면 V자, 아니면 직선 + 진동 잔존.
    const nockTopY = BOW_Y - BOW_RADIUS
    const nockBotY = BOW_Y + BOW_RADIUS
    let pullX = BOW_X + 4
    let pullY = BOW_Y
    if (drag) {
      pullX = drag.x; pullY = drag.y
    } else if (stringSnapTRef.current > 0) {
      // 발사 직후 시위 진동 — 약간 좌우 흔들림
      const t = stringSnapTRef.current
      const wobble = Math.sin(t * 80) * 4 * (t / 0.18)
      pullX = BOW_X + wobble
      pullY = BOW_Y
    }
    ctx.save()
    ctx.strokeStyle = 'rgba(245,223,166,0.95)'
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.moveTo(BOW_X, nockTopY)
    ctx.lineTo(pullX, pullY)
    ctx.lineTo(BOW_X, nockBotY)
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
    const speed = ARROW_SPEED_MAX * power

    // 발사 궤적 미리보기 — 0.5초 분량 점선 (약 8개 점)
    ctx.save()
    ctx.fillStyle = `rgba(255,216,107,${0.45 + power * 0.45})`
    let px = BOW_X, py = BOW_Y
    let pvx = Math.cos(angle) * speed
    let pvy = Math.sin(angle) * speed
    const stepDt = 0.06
    for (let i = 0; i < 12; i++) {
      pvy += ARROW_GRAVITY * stepDt
      px += pvx * stepDt
      py += pvy * stepDt
      const dotR = 3 - i * 0.18
      if (dotR <= 0) break
      ctx.beginPath()
      ctx.arc(px, py, dotR, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()

    // 발사 방향 직선 (활 → 짧은 화살표)
    const len = 60 + power * 80
    const ex = BOW_X + Math.cos(angle) * len
    const ey = BOW_Y + Math.sin(angle) * len
    ctx.save()
    ctx.strokeStyle = `rgba(255,216,107,${0.5 + power * 0.4})`
    ctx.lineWidth = 2
    ctx.setLineDash([6, 6])
    ctx.beginPath()
    ctx.moveTo(BOW_X, BOW_Y); ctx.lineTo(ex, ey)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.restore()

    // 각도 호 (활 주변 작게)
    const angleDeg = Math.round((-angle * 180) / Math.PI)   // -180~180, 위로 양수가 자연스럽게
    ctx.save()
    ctx.strokeStyle = 'rgba(255,216,107,0.5)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(BOW_X, BOW_Y, 30, 0, -angle, angle < 0)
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

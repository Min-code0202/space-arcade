import { useEffect, useMemo, useReducer, useRef } from 'react'
import { RA_FALL_ASSETS } from '../assets'
import { COLOR, FONT_NUMERIC } from '../tokens'
import {
  CANVAS_W, CANVAS_H,
  BOW_X, BOW_Y, BOW_RADIUS,
  MAX_DRAG_DIST, MIN_DRAG_DIST,
  ARROW_SPEED_MAX, ARROW_GRAVITY, ARROW_LIFETIME, ARROW_LENGTH,
  ARROW_BOUND_X_MAX, ARROW_BOUND_Y_MAX,
  targetHitReward,
  BULL_RATIO,
  TARGET_RX_RATIO, HIT_TARGET_VISUAL_MS, TARGET_BLINK_LEAD_MS,
  COMBO_MULTIPLIER_STEP, COMBO_MULTIPLIER_CAP,
  phaseAt,
  type TargetKind,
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
  popupKind?: TargetKind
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

// 카메라 — 화살 따라 panning + zoom (cinematic). bg는 world 좌표에 그려서 같이 panning.
const ZOOM_FOLLOW = 1.4
const ZOOM_IDLE   = 1.0
const HIT_PAUSE_S = 0.7
const CAM_LERP    = 8
const IDLE_CAM_X  = 480
const IDLE_CAM_Y  = 270
// world 너비 — 표적 우측(1500) + 여유. 카메라가 이 너비 안에서 panning.
// bg는 자연 비율로 그려지고(stretch X), 우측 여백(1350~1700)은 dusk navy fill로 자연스러운 연속.
const BG_WORLD_WIDTH_MIN = 1700
// FEVER 모드 — phaseAt(elapsedMs).phase === 'fever'일 때 (마지막 10초).
// zoom 1.0 유지 (layout 일관성). 효과: 활 근처 spawn + 빠른 연사 + 시각 보더.
const FEVER_ZOOM = 1.0

/**
 * 활쏘기 캔버스.
 * - 좌측 활(고정) 위에서 mousedown → 시위 당김 (방향 = 발사 반대, 거리 = 파워)
 * - 발사 시 카메라가 화살 따라감 (zoom in + pan), 명중 또는 화면 밖 시 복귀
 * - 활시위는 활 자산과 별도로 그림 (위 nock → 화살 끝/시위 잡힘 → 아래 nock V자)
 * - mouseup 후 0.1초 시위 진동
 * - 드래그 가이드: 점선 발사 궤적 (포물선 시뮬) + 각도(°) + 파워 바
 */
// DEV + ?debug=1 (또는 ?dev=1) 쿼리에서만 좌상단 진단 텍스트 표시.
const showDebug = (() => {
  if (!import.meta.env.DEV) return false
  if (typeof window === 'undefined') return false
  const q = new URLSearchParams(window.location.search)
  return q.has('debug') || q.has('dev')
})()

export function BowGame({ seed, paused, elapsedMs, onScoreChange }: BowGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const sequence = useMemo(() => buildTargetSequence(seed), [seed])

  const arrowsRef = useRef<Arrow[]>([])
  const arrowIdRef = useRef(1)
  // consumedRef = Map<targetId, hitElapsedMs> — 명중 후 잔상 표시 시간 추적용.
  // .has(id)는 그대로 작동 (재명중 방지). 잔상 fade-out은 elapsedMs - hitMs로 계산.
  const consumedRef = useRef<Map<number, number>>(new Map())
  const missedRef = useRef<Set<number>>(new Set())
  const totalScoreRef = useRef(0)
  // 콤보는 1부터 시작 — 첫 명중 시 ×2, miss 시 ×1로 reset.
  // multiplier는 증가 전 값으로 계산 → 첫 명중은 보너스 0, 두 번째부터 +15%.
  const comboRef = useRef(1)
  // 시위 진동 — mouseup 후 잔여 시간(s)
  const stringSnapTRef = useRef(0)

  // 카메라 ref (리렌더 trigger 없이 RAF에서만 갱신)
  const camRef = useRef<Camera>({
    stage: 'idle', cx: IDLE_CAM_X, cy: IDLE_CAM_Y, zoom: ZOOM_IDLE,
    followId: null, pauseT: 0,
  })

  // Stickman Archer 패턴 — mousedown 위치를 anchor로 잡음.
  // drag 시각: anchor → 현재 마우스 직선 (활 위치와 무관, 화면 어디서든 그려짐)
  // 발사: vector = (mouse - anchor), 화살은 활에서 vector 반대 방향으로 발사.
  //
  // ⚠ Stale closure 회피 — RAF 루프(useEffect 안 loop)는 마운트 시점 render 함수
  // closure를 잡고 있어 useState로 만든 drag는 캔버스 그리기에서 영원히 초기 값으로 보임.
  // 따라서 ref를 진실의 소스로 사용 + forceUpdate로 React DOM 패널만 별도 sync.
  type Drag = { ax: number; ay: number; x: number; y: number } | null
  const dragRef = useRef<Drag>(null)
  const [, forceTick] = useReducer((n: number) => (n + 1) & 0x3fffffff, 0)
  const setDrag = (next: Drag) => {
    dragRef.current = next
    forceTick()
  }

  // ⚠ elapsedMs도 동일 stale closure — RAF 루프가 옛 값을 잡으면 activeTargets()가
  // elapsedMs=0으로 영원히 필터링해서 "표적이 안 뜨는" 증상.
  const elapsedMsRef = useRef(elapsedMs)
  useEffect(() => { elapsedMsRef.current = elapsedMs }, [elapsedMs])

  // 진단용 — 마지막 명중의 kind/score/combo
  const lastHitRef = useRef<{ kind: TargetKind; score: number; gained: number; combo: number } | null>(null)

  const imgsRef = useRef<{
    bg: HTMLImageElement; bow: HTMLImageElement;
    arrow: HTMLImageElement; arrowStuck: HTMLImageElement;
    // 표적 — 3종 + 호환용 단일 target
    target: HTMLImageElement;
    targetSun: HTMLImageElement; targetMoon: HTMLImageElement; targetStar: HTMLImageElement;
  }>({
    bg: new Image(), bow: new Image(),
    arrow: new Image(), arrowStuck: new Image(),
    target: new Image(),
    targetSun: new Image(), targetMoon: new Image(), targetStar: new Image(),
  })
  useEffect(() => {
    imgsRef.current.bg.src = RA_FALL_ASSETS.bg
    imgsRef.current.bow.src = RA_FALL_ASSETS.bow
    imgsRef.current.arrow.src = RA_FALL_ASSETS.arrow
    imgsRef.current.arrowStuck.src = RA_FALL_ASSETS.arrowStuck
    imgsRef.current.target.src = RA_FALL_ASSETS.target
    imgsRef.current.targetSun.src = RA_FALL_ASSETS.targetSun
    imgsRef.current.targetMoon.src = RA_FALL_ASSETS.targetMoon
    imgsRef.current.targetStar.src = RA_FALL_ASSETS.targetStar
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

  // FEVER 모드 = 현재 phase가 'fever'일 때. 카메라 follow X + 발사 딜레이 X.
  const isFever = () => phaseAt(elapsedMsRef.current).phase === 'fever'

  // 입력 — mousedown 위치 = anchor (Stickman Archer 패턴)
  // FEVER 중엔 카메라 stage 무관하게 발사 가능 (피버 = 빠른 연사)
  const onPointerDown = (e: React.PointerEvent) => {
    if (paused) return
    if (!isFever() && camRef.current.stage !== 'idle') return
    const p = cssToCanvas(e)
    if (!p) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ ax: p.x, ay: p.y, x: p.x, y: p.y })
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const cur = dragRef.current
    if (!cur || paused) return
    const p = cssToCanvas(e)
    if (!p) return
    setDrag({ ax: cur.ax, ay: cur.ay, x: p.x, y: p.y })
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const cur = dragRef.current
    if (!cur || paused) {
      setDrag(null)
      return
    }
    e.currentTarget.releasePointerCapture(e.pointerId)
    // vector = mouse - anchor. 발사는 그 반대 방향.
    const dx = cur.x - cur.ax
    const dy = cur.y - cur.ay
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
      trail: [],
    })
    // 시위 진동 + 카메라 follow 개시 (FEVER 중엔 follow 안 함, idle 유지)
    stringSnapTRef.current = 0.18
    if (!isFever()) {
      camRef.current = {
        ...camRef.current,
        stage: 'flying',
        followId: id,
        pauseT: 0,
      }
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
    const dtArrow = cam.stage === 'hit' ? 0 : dt
    const arr = arrowsRef.current
    for (const a of arr) {
      if (a.hitTargetId !== null) {
        // popupT 음수까지 감소 (drawScorePopups는 ≤0이면 그리지 않음).
        // life도 감소 → 화살이 표적 잔상과 함께 사라지도록.
        if (a.popupT !== undefined) a.popupT -= dt
        a.life -= dt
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
    // 화살 정리 + miss 판정 — "쏜 화살이 명중 없이 사라지면 miss".
    // lifetime 종료 OR 월드 경계 벗어남 → 둘 다 miss로 판정 (단순/명확).
    // 한 프레임에 여러 화살 miss여도 콤보는 한 번만 reset (1 → 1 변화 없음).
    const HIT_LINGER_S = HIT_TARGET_VISUAL_MS / 1000 + 0.2
    let missThisFrame = false
    arrowsRef.current = arr.filter((a) => {
      if (a.hitTargetId !== null) return a.life > -HIT_LINGER_S
      const inBounds = a.x > -300 && a.x < ARROW_BOUND_X_MAX && a.y < ARROW_BOUND_Y_MAX
      const alive = a.life > 0
      if (alive && inBounds) return true
      // 화살 제거 시점 = miss (명중 못 하고 사라짐)
      missThisFrame = true
      return false
    })
    if (missThisFrame && comboRef.current > 1) {
      comboRef.current = 1
      playMissSfx()
      onScoreChange(totalScoreRef.current, 1)
    }
  }

  // segment vs ellipse(center=(cx,cy), rx, ry, tilt) 충돌 — 평면 옆모습 + 비스듬한 표적.
  // 좌표를 ellipse local frame(translate + rotate -tilt)으로 옮긴 뒤 (x/rx, y/ry)로 정규화 → unit circle.
  // 반환:
  //   t        = 진입 비율 (segment의 entry — 화살이 박힐 위치, 원래 segment 기준)
  //   distNorm = 화살 path가 중심에 **가장 가까이 접근한 점**의 정규화 거리 (0=정중앙, 1=경계).
  //   ⚠ 진입점 distNorm은 항상 ≈1이므로 bull 판정에 못 씀. 반드시 closest approach 사용.
  function segEllipseHit(
    ax: number, ay: number, bx: number, by: number,
    cx: number, cy: number, rx: number, ry: number, tilt: number,
  ): { t: number; distNorm: number } | null {
    // 1. translate to ellipse-local
    let lax = ax - cx, lay = ay - cy
    let lbx = bx - cx, lby = by - cy
    // 2. rotate by -tilt (ellipse를 axis-aligned로 만듦)
    if (tilt !== 0) {
      const c = Math.cos(-tilt), s = Math.sin(-tilt)
      const t1x = lax * c - lay * s
      const t1y = lax * s + lay * c
      const t2x = lbx * c - lby * s
      const t2y = lbx * s + lby * c
      lax = t1x; lay = t1y; lbx = t2x; lby = t2y
    }
    // 3. normalize to unit circle (rx, ry로 나눔)
    const sax = lax / rx, say = lay / ry
    const sbx = lbx / rx, sby = lby / ry
    const dx = sbx - sax, dy = sby - say
    const fx = sax, fy = say
    const A = dx * dx + dy * dy
    if (A === 0) {
      // segment 길이 0 — 그냥 점 위치로 판정
      const d0 = Math.hypot(fx, fy)
      return d0 <= 1 ? { t: 0, distNorm: d0 } : null
    }
    const B = 2 * (fx * dx + fy * dy)
    const C = fx * fx + fy * fy - 1
    const disc = B * B - 4 * A * C
    if (disc < 0) return null
    const sq = Math.sqrt(disc)
    const t1 = (-B - sq) / (2 * A)
    const t2 = (-B + sq) / (2 * A)
    // entry t (segment 안 0~1 범위) — 화살이 박히는 시각 위치용
    const t = t1 >= 0 && t1 <= 1 ? t1 : t2 >= 0 && t2 <= 1 ? t2 : -1
    if (t < 0) return null
    // closest approach to origin (정규화 공간 직선) — segment 너머도 허용.
    // ⚠ clamp [0,1]로 막으면 안 됨: 화살은 한 프레임 25px만 이동하는데 표적 반경 32~60px.
    // 한 프레임에 진입만 하고 멈춰서 distNorm이 ≈ entry(≈1)에 묶임 → 항상 outer 오판.
    // 화살의 직선 path 전체에서 중심에 가장 가까운 점을 찾아야 정확한 bull/outer 판정.
    const tcLine = -(sax * dx + say * dy) / A
    const cxN = sax + dx * tcLine
    const cyN = say + dy * tcLine
    const distNorm = Math.hypot(cxN, cyN)
    return { t, distNorm }
  }

  function activeTargets(): TargetSpawn[] {
    return sequence.filter(
      (s) => {
        const e = elapsedMsRef.current
        return e >= s.spawnAt && e < s.despawnAt && !consumedRef.current.has(s.id)
      },
    )
  }

  // 명중된 후 잔상 표시 중인 표적 + fade 진행도 (0 = 방금 명중, 1 = 사라지기 직전).
  function hitVisualTargets(): { spawn: TargetSpawn; fadeT: number }[] {
    const e = elapsedMsRef.current
    const out: { spawn: TargetSpawn; fadeT: number }[] = []
    for (const [id, hitMs] of consumedRef.current) {
      const age = e - hitMs
      if (age >= 0 && age < HIT_TARGET_VISUAL_MS) {
        const spawn = sequence.find((s) => s.id === id)
        if (spawn) out.push({ spawn, fadeT: age / HIT_TARGET_VISUAL_MS })
      }
    }
    return out
  }

  function checkCollisions() {
    const targets = activeTargets()
    const now = elapsedMsRef.current
    for (const a of arrowsRef.current) {
      if (a.hitTargetId !== null) continue
      const prev = a.trail[a.trail.length - 1] ?? { x: a.x, y: a.y }
      let bestT = Infinity
      let bestTarget: TargetSpawn | null = null
      let bestHX = a.x, bestHY = a.y
      for (const t of targets) {
        const tx = targetCurrentX(t, now)
        // ellipse 충돌 (kind 무관) — 명중 여부만 판정. 점수는 kind별 단일값.
        const rx = t.radius * TARGET_RX_RATIO
        const ry = t.radius
        const hit = segEllipseHit(prev.x, prev.y, a.x, a.y, tx, t.cy, rx, ry, t.tilt)
        if (hit && hit.t < bestT) {
          bestT = hit.t
          bestTarget = t
          bestHX = prev.x + (a.x - prev.x) * hit.t
          bestHY = prev.y + (a.y - prev.y) * hit.t
        }
      }
      if (bestTarget) {
        // kind별 단일 점수 + combo gain (hitbox 위치 무관 — 명중하면 정해진 점수).
        // sun: +10/c+1, moon: +20/c+2, star: +50/c+3.
        const { score, comboGain } = targetHitReward(bestTarget.kind)
        const mult = Math.min(COMBO_MULTIPLIER_CAP, 1 + (comboRef.current - 1) * COMBO_MULTIPLIER_STEP)
        const gained = Math.round(score * mult)
        comboRef.current += comboGain
        totalScoreRef.current += gained
        lastHitRef.current = { kind: bestTarget.kind, score, gained, combo: comboRef.current - comboGain }
        // Map.set으로 hitMs 기록 → 잔상 fade 계산용.
        consumedRef.current.set(bestTarget.id, now)
        a.hitTargetId = bestTarget.id
        // 화살을 표적 안으로 더 깊이 박음 — 표적 반지름의 60%만큼 비행 방향으로 push.
        // 이전엔 entry point(ellipse 경계)에서 멈춰서 화살과 표적 사이 공백처럼 보였음.
        const vlen = Math.hypot(a.vx, a.vy) || 1
        const embedDepth = bestTarget.radius * 0.6
        a.x = bestHX + (a.vx / vlen) * embedDepth
        a.y = bestHY + (a.vy / vlen) * embedDepth
        a.life = 0
        a.popupScore = gained
        a.popupKind = bestTarget.kind
        a.popupT = 0.9
        // 표적 종류별 명중 사운드
        playHitSfx(bestTarget.kind)
        onScoreChange(totalScoreRef.current, comboRef.current)
        camRef.current = { ...camRef.current, stage: 'hit', pauseT: HIT_PAUSE_S }
      }
    }
    // 표적 despawn은 단순 cleanup (콤보 reset 안 함).
    // moon/star는 lifetime 짧아 자주 despawn되는데 매번 reset되면 콤보 못 쌓음.
    // 콤보 reset은 active miss(화살 발사 후 lifetime 종료까지 미명중)로만 (updateArrows()).
    for (const t of sequence) {
      if (elapsedMsRef.current >= t.despawnAt && !consumedRef.current.has(t.id) && !missedRef.current.has(t.id)) {
        missedRef.current.add(t.id)
      }
    }
  }

  // 카메라 cx/cy를 bg 안으로 clamp — 캔버스 가장자리에 void 노출 방지.
  // bg 자연 너비를 dynamic 사용 (asset 미로딩 시 BG_WORLD_WIDTH_MIN fallback).
  function clampCameraToBg(cam: Camera) {
    const bg = imgsRef.current.bg
    const bgW = (bg.complete && bg.naturalWidth > 0)
      ? (bg.naturalWidth / bg.naturalHeight) * CANVAS_H
      : BG_WORLD_WIDTH_MIN
    const halfVisW = (CANVAS_W / 2) / cam.zoom
    const halfVisH = (CANVAS_H / 2) / cam.zoom
    cam.cx = Math.max(halfVisW, Math.min(bgW - halfVisW, cam.cx))
    cam.cy = Math.max(halfVisH, Math.min(CANVAS_H - halfVisH, cam.cy))
  }

  function updateCamera(dt: number) {
    const cam = camRef.current
    // FEVER 중엔 cinematic 모두 skip — idle 위치 + zoom out 유지.
    if (isFever()) {
      const lerp = (a: number, b: number, t: number) => a + (b - a) * t
      const t = Math.min(1, dt * CAM_LERP)
      cam.cx = lerp(cam.cx, IDLE_CAM_X, t)
      cam.cy = lerp(cam.cy, IDLE_CAM_Y, t)
      cam.zoom = lerp(cam.zoom, FEVER_ZOOM, t)
      cam.stage = 'idle'
      cam.followId = null
      cam.pauseT = 0
      clampCameraToBg(cam)
      return
    }
    if (cam.stage === 'hit') {
      cam.pauseT -= dt
      if (cam.pauseT <= 0) {
        cam.stage = 'return'
      }
      // hit 단계에서도 cam.cx/cy는 그대로지만 안전장치로 clamp
      clampCameraToBg(cam)
      return
    }
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t
    const t = Math.min(1, dt * CAM_LERP)
    if (cam.stage === 'flying') {
      const arrow = arrowsRef.current.find((a) => a.id === cam.followId && a.hitTargetId === null)
      if (!arrow) {
        cam.stage = 'return'
        return
      }
      // 화살 위치로 panning + zoom 들어감
      cam.cx = lerp(cam.cx, arrow.x, t)
      cam.cy = lerp(cam.cy, arrow.y, t)
      cam.zoom = lerp(cam.zoom, ZOOM_FOLLOW, t)
      // bg가 항상 캔버스 풀 커버하도록 clamp (캔버스 빈 공백 방지)
      clampCameraToBg(cam)
    } else if (cam.stage === 'return') {
      cam.cx = lerp(cam.cx, IDLE_CAM_X, t)
      cam.cy = lerp(cam.cy, IDLE_CAM_Y, t)
      cam.zoom = lerp(cam.zoom, ZOOM_IDLE, t)
      if (
        Math.abs(cam.cx - IDLE_CAM_X) < 2 &&
        Math.abs(cam.cy - IDLE_CAM_Y) < 2 &&
        Math.abs(cam.zoom - ZOOM_IDLE) < 0.02
      ) {
        cam.stage = 'idle'
        cam.followId = null
        cam.cx = IDLE_CAM_X; cam.cy = IDLE_CAM_Y; cam.zoom = ZOOM_IDLE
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

    // 캔버스 베이스 fill — Dusk navy. bg/카메라 너머로 노출되는 영역의 안전장치.
    ctx.fillStyle = '#1a0e2c'
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)

    // ── 월드 레이어 (카메라 적용) ── bg / 표적 / 화살 / 점수popup
    ctx.save()
    applyCamera(ctx)
    // bg를 자연 비율 그대로 그림 (stretch X — 깨짐 방지).
    // 너비는 (naturalWidth/naturalHeight) * CANVAS_H로 자동 계산.
    // 베이스 dusk navy fill이 bg 너머 영역을 덮음.
    const bg = imgsRef.current.bg
    if (bg.complete && bg.naturalWidth > 0) {
      const naturalScaledW = (bg.naturalWidth / bg.naturalHeight) * CANVAS_H
      ctx.drawImage(bg, 0, 0, naturalScaledW, CANVAS_H)
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H)
      g.addColorStop(0, '#3a2a5a')
      g.addColorStop(1, '#1a0e2c')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, BG_WORLD_WIDTH_MIN, CANVAS_H)
    }
    // 활성 표적 — despawn 직전엔 깜박여서 타이밍 신호.
    const e = elapsedMsRef.current
    for (const t of activeTargets()) {
      const tx = targetCurrentX(t, e)
      const remain = t.despawnAt - e
      let blink = 1
      if (remain < TARGET_BLINK_LEAD_MS) {
        const accel = 1 + (1 - remain / TARGET_BLINK_LEAD_MS) * 2
        const period = 200 / accel
        const tick = Math.floor(e / period) % 2
        blink = tick === 0 ? 1.0 : 0.35
      }
      drawTarget(ctx, tx, t.cy, t.radius, t.tilt, t.kind, 0, blink)
    }
    // 명중 후 잔상 — fade-out
    for (const { spawn, fadeT } of hitVisualTargets()) {
      const tx = targetCurrentX(spawn, e)
      drawTarget(ctx, tx, spawn.cy, spawn.radius, spawn.tilt, spawn.kind, fadeT, 1)
    }
    drawArrows(ctx)
    drawScorePopups(ctx)
    // 활도 world layer 안에서 그림 — 화살 시작 위치(BOW_X/Y, 월드 좌표)와 일치.
    // FEVER zoom out 시 활/화살 같은 transform 적용 → 시각적 정합성.
    const camStage = camRef.current.stage
    if (isFever() || camStage === 'idle' || camStage === 'return') {
      drawBow(ctx)
    }
    ctx.restore()

    // ── UI 레이어 (transform 없음) ── 드래그 가이드 (마우스 캔버스 좌표 기반).
    if ((isFever() || camStage === 'idle' || camStage === 'return') && dragRef.current) {
      drawDragGuide(ctx)
    }

    // ── Phase 라벨 — 모든 페이즈에 공통 (sun/moon/star/fever) ──
    drawPhaseLabel(ctx)

    // ── FEVER 오버레이 — 빨강 글로우 보더 ──
    if (isFever()) drawFeverOverlay(ctx)

    // ── 진단 (좌상단 작은 텍스트) — DEV에서 ?debug=1 쿼리일 때만 표시 ──
    if (showDebug) drawDebugText(ctx)
  }

  // 현재 페이즈 라벨 — 상단 중앙. fever면 펄스 색 (drawFeverOverlay와 협업).
  function drawPhaseLabel(ctx: CanvasRenderingContext2D) {
    const phase = phaseAt(elapsedMsRef.current)
    const isFv = phase.phase === 'fever'
    const t = elapsedMsRef.current / 1000
    const pulse = 0.5 + 0.5 * Math.sin(t * (isFv ? 6 : 2))
    ctx.save()
    ctx.font = `900 ${isFv ? 28 : 18}px ${FONT_NUMERIC}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    const y = isFv ? 14 : 12
    ctx.lineWidth = isFv ? 5 : 3.5
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#1a0e08'
    ctx.fillStyle = phase.color
    if (isFv) {
      ctx.shadowColor = phase.color
      ctx.shadowBlur = 14 + pulse * 12
    }
    ctx.globalAlpha = isFv ? 0.85 + pulse * 0.15 : 0.7 + pulse * 0.2
    ctx.strokeText(phase.label, CANVAS_W / 2, y)
    ctx.fillText(phase.label, CANVAS_W / 2, y)
    ctx.restore()
  }

  function drawFeverOverlay(ctx: CanvasRenderingContext2D) {
    // 시간 기반 펄스 (sin) — 0~1
    const t = elapsedMsRef.current / 1000
    const pulse = 0.5 + 0.5 * Math.sin(t * 6)
    // 가장자리 빨강 글로우 보더 (라벨은 drawPhaseLabel이 처리)
    ctx.save()
    const w = 8 + pulse * 6
    ctx.shadowColor = '#ff5050'
    ctx.shadowBlur = 24 + pulse * 18
    ctx.strokeStyle = `rgba(255, 80, 80, ${0.6 + pulse * 0.3})`
    ctx.lineWidth = w
    ctx.strokeRect(w / 2, w / 2, CANVAS_W - w, CANVAS_H - w)
    ctx.restore()

    // FEVER 행동 안내 — "마구 쏘세요!" 큰 텍스트, 화면 중앙 상단(phase 라벨 아래).
    ctx.save()
    ctx.font = `900 22px ${FONT_NUMERIC}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.lineWidth = 5
    ctx.lineJoin = 'round'
    const y = 48
    ctx.shadowColor = '#ff5050'
    ctx.shadowBlur = 12 + pulse * 10
    ctx.strokeStyle = '#3a0808'
    ctx.fillStyle = `rgba(255, 240, 200, ${0.9 + pulse * 0.1})`
    const label = '마구 쏘세요!'
    ctx.strokeText(label, CANVAS_W / 2, y)
    ctx.fillText(label, CANVAS_W / 2, y)
    ctx.restore()
  }

  function drawDebugText(ctx: CanvasRenderingContext2D) {
    const cam = camRef.current
    const drag = dragRef.current
    ctx.save()
    ctx.font = `12px ${FONT_NUMERIC}`
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    ctx.strokeStyle = 'rgba(0,0,0,0.85)'
    ctx.lineWidth = 3
    const e = elapsedMsRef.current
    const active = activeTargets()
    const lines = [
      `drag: ${drag ? `anchor(${Math.round(drag.ax)},${Math.round(drag.ay)}) → (${Math.round(drag.x)},${Math.round(drag.y)})` : 'OFF'}`,
      `cam: ${cam.stage} zoom=${cam.zoom.toFixed(2)}`,
      `arrows: ${arrowsRef.current.length}`,
      `bow: (${BOW_X}, ${BOW_Y})`,
      `t=${(e / 1000).toFixed(1)}s  targets active=${active.length}/${sequence.length}`,
    ]
    if (active.length > 0) {
      const t0 = active[0]
      lines.push(`  → first: id=${t0.id} cx=${Math.round(t0.cx)} cy=${Math.round(t0.cy)} r=${Math.round(t0.radius)}`)
    }
    const lh = lastHitRef.current
    if (lh) {
      lines.push(`last hit: ${lh.kind} → +${lh.gained} (base ${lh.score}, combo×${lh.combo})`)
    }
    let y = 16
    for (const line of lines) {
      ctx.strokeText(line, 8, y)
      ctx.fillText(line, 8, y)
      y += 14
    }
    ctx.restore()
  }

  function drawTarget(
    ctx: CanvasRenderingContext2D,
    x: number, y: number, r: number, tilt: number, kind: TargetKind,
    fadeT: number, blinkOpacity: number = 1,
  ) {
    // kind별 에셋 우선 사용. 미로딩 시 호환용 target.webp → procedural fallback.
    const kindImg = kind === 'sun'  ? imgsRef.current.targetSun
                  : kind === 'moon' ? imgsRef.current.targetMoon
                  :                   imgsRef.current.targetStar
    const fallbackImg = imgsRef.current.target
    const useImg =
      kindImg.complete && kindImg.naturalWidth > 0 ? kindImg :
      fallbackImg.complete && fallbackImg.naturalWidth > 0 ? fallbackImg :
      null
    const rx = r * TARGET_RX_RATIO
    const ry = r
    ctx.save()
    const fadeAlpha = fadeT > 0 ? Math.max(0, 1 - fadeT) : 1
    ctx.globalAlpha = fadeAlpha * blinkOpacity
    ctx.translate(x, y)
    if (tilt !== 0) ctx.rotate(tilt)
    if (useImg) {
      ctx.drawImage(useImg, -rx, -ry, rx * 2, ry * 2)
      ctx.restore()
      return
    }
    // procedural fallback — kind별 시각 차등.
    drawTargetFallback(ctx, r, rx, ry, kind)
    ctx.restore()
  }

  // procedural 표적 (asset 미로딩 시) — kind별 시각 명확히 구분.
  function drawTargetFallback(ctx: CanvasRenderingContext2D, r: number, rx: number, ry: number, kind: TargetKind) {
    const INK = '#3a1808'
    ctx.lineWidth = 3
    ctx.strokeStyle = INK
    if (kind === 'sun') {
      // 라(태양) — 큰 gold 디스크 + bull 안쪽 진한 amber
      ctx.fillStyle = '#ffd86b'
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#d4a857'
      ctx.beginPath(); ctx.ellipse(0, 0, rx * BULL_RATIO, ry * BULL_RATIO, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.fillStyle = INK
      ctx.beginPath(); ctx.arc(0, 0, Math.max(2, r * 0.08), 0, Math.PI * 2); ctx.fill()
    } else if (kind === 'moon') {
      // 달 — silver crescent (큰 원 + 살짝 옆 작은 원으로 마스크)
      ctx.fillStyle = '#c8d4e0'
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      // 마스크: 우측 살짝 위 작은 원으로 어둡게 → crescent 효과
      ctx.fillStyle = '#1a0e2c'
      ctx.beginPath(); ctx.ellipse(rx * 0.3, -ry * 0.15, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2); ctx.fill()
      // bull = 작은 silver 점 (좌측 부분)
      ctx.fillStyle = '#f0f4f8'
      ctx.beginPath(); ctx.arc(-rx * 0.25, 0, Math.max(2, r * 0.15), 0, Math.PI * 2); ctx.fill()
    } else {
      // 별 — lapis 5점성
      ctx.fillStyle = '#3a5a8a'
      const points = 5
      const outer = Math.min(rx, ry)
      const inner = outer * 0.4
      ctx.beginPath()
      for (let i = 0; i < points * 2; i++) {
        const a = (i * Math.PI) / points - Math.PI / 2
        const rad = i % 2 === 0 ? outer : inner
        const px = Math.cos(a) * rad
        const py = Math.sin(a) * rad
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath(); ctx.fill(); ctx.stroke()
      // bull = 중앙 골드 점
      ctx.fillStyle = '#ffd86b'
      ctx.beginPath(); ctx.arc(0, 0, inner * 0.5, 0, Math.PI * 2); ctx.fill()
    }
  }

  function drawArrows(ctx: CanvasRenderingContext2D) {
    const arrowImg = imgsRef.current.arrow
    // trail (비행 잔상) — 외곽 흰색 + 본선 골드. 어두운/밝은 배경 모두 또렷.
    ctx.save()
    ctx.lineCap = 'round'
    for (const a of arrowsRef.current) {
      if (a.hitTargetId !== null || a.trail.length < 2) continue
      for (let i = 1; i < a.trail.length; i++) {
        const p0 = a.trail[i - 1]
        const p1 = a.trail[i]
        const t = i / a.trail.length
        // 외곽 (흰색)
        ctx.strokeStyle = `rgba(255,255,255,${t * 0.5})`
        ctx.lineWidth = 3 + t * 3
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke()
        // 본선 (골드)
        ctx.strokeStyle = `rgba(255,216,107,${t * 0.85})`
        ctx.lineWidth = 1.5 + t * 2
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke()
      }
      // trail 끝 → 현재 위치 (가장 또렷)
      const last = a.trail[a.trail.length - 1]
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'
      ctx.lineWidth = 6
      ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(a.x, a.y); ctx.stroke()
      ctx.strokeStyle = COLOR.goldHi
      ctx.lineWidth = 3
      ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(a.x, a.y); ctx.stroke()
    }
    ctx.restore()

    const stuckImg = imgsRef.current.arrowStuck
    for (const a of arrowsRef.current) {
      const angle = Math.atan2(a.vy, a.vx)
      ctx.save()
      ctx.translate(a.x, a.y)
      ctx.rotate(angle)
      // 명중한 화살 = arrow_stuck.webp (절반 박힌 시각). 비행 중 = arrow.webp.
      const useStuck = a.hitTargetId !== null && stuckImg.complete && stuckImg.naturalWidth > 0
      if (useStuck) {
        // arrow_stuck = 64×34 logical, 깃이 좌측 / 박힌 끝(잘린 면)이 우측.
        // anchor를 박힌 끝에 두고 그림 → (a.x, a.y)는 표적 표면 위치, 화살은 그 좌측으로 뻗음.
        const stuckW = ARROW_LENGTH * 0.7
        const stuckH = ARROW_LENGTH * 0.36
        ctx.drawImage(stuckImg, -stuckW, -stuckH / 2, stuckW, stuckH)
      } else if (arrowImg.complete && arrowImg.naturalWidth > 0) {
        ctx.drawImage(arrowImg, -ARROW_LENGTH * 0.85, -ARROW_LENGTH * 0.18, ARROW_LENGTH, ARROW_LENGTH * 0.36)
      } else {
        // 또렷한 화살 (외곽 흰색 + 본선 골드)
        // 샤프트 외곽
        ctx.strokeStyle = 'rgba(255,255,255,0.9)'
        ctx.lineWidth = 6
        ctx.lineCap = 'round'
        ctx.beginPath(); ctx.moveTo(-ARROW_LENGTH, 0); ctx.lineTo(0, 0); ctx.stroke()
        // 샤프트 본선
        ctx.strokeStyle = COLOR.ink
        ctx.lineWidth = 3
        ctx.beginPath(); ctx.moveTo(-ARROW_LENGTH, 0); ctx.lineTo(0, 0); ctx.stroke()
        // 깃 (뒷쪽)
        ctx.fillStyle = COLOR.goldHi
        ctx.strokeStyle = 'rgba(0,0,0,0.85)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(-ARROW_LENGTH, -5); ctx.lineTo(-ARROW_LENGTH + 9, 0); ctx.lineTo(-ARROW_LENGTH, 5); ctx.closePath()
        ctx.fill(); ctx.stroke()
        // 촉 (앞쪽) — 큼직
        ctx.fillStyle = COLOR.goldHi
        ctx.beginPath()
        ctx.moveTo(0, 0); ctx.lineTo(-9, -5); ctx.lineTo(-9, 5); ctx.closePath()
        ctx.fill(); ctx.stroke()
      }
      ctx.restore()
    }
  }

  function drawBow(ctx: CanvasRenderingContext2D) {
    const bowImg = imgsRef.current.bow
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

    // 활은 항상 정지 — 활 본체만 그리고 부속 표시(노킹 화살, 드래그 인디케이터)는 그리지 않음.
    // 시위 진동(snap)은 발사 직후 짧게만.
    const nockTopY = BOW_Y - BOW_RADIUS * 1.5
    const nockBotY = BOW_Y + BOW_RADIUS * 1.5
    let pullX = BOW_X + 2
    let pullY = BOW_Y
    if (stringSnapTRef.current > 0) {
      const t = stringSnapTRef.current
      const wobble = Math.sin(t * 80) * 4 * (t / 0.18)
      pullX = BOW_X + wobble
      pullY = BOW_Y
    }
    ctx.save()
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(BOW_X, nockTopY); ctx.lineTo(pullX, pullY); ctx.lineTo(BOW_X, nockBotY)
    ctx.stroke()
    ctx.strokeStyle = '#f5dfa6'
    ctx.lineWidth = 2.2
    ctx.beginPath()
    ctx.moveTo(BOW_X, nockTopY); ctx.lineTo(pullX, pullY); ctx.lineTo(BOW_X, nockBotY)
    ctx.stroke()
    ctx.restore()
  }

  function drawDragGuide(ctx: CanvasRenderingContext2D) {
    const drag = dragRef.current
    if (!drag) return
    // 벽화체(Fresco) — 평면 papyrus + 거친 ink outline.
    // 그라디언트/글로우/펄스/chevron 흐름 X. 단색 + 두꺼운 검정 stroke.
    const dx = drag.x - drag.ax
    const dy = drag.y - drag.ay
    const dist = Math.hypot(dx, dy)
    const power = Math.min(MAX_DRAG_DIST, dist) / MAX_DRAG_DIST
    const launchAngle = Math.atan2(-dy, -dx)
    const launchDeg = (launchAngle * 180) / Math.PI

    // 파워 임계점 색 (단색 전환만, 그라디언트 X)
    // < 0.4 papyrus / 0.4~0.7 gold / 0.7~0.99 amber / 0.99 lapis (이집트 청금석 = 신성/정점)
    const fillColor = power >= 0.99 ? '#3a5a8a'
                    : power >= 0.7  ? '#d4a857'
                    : power >= 0.4  ? '#ffd86b'
                    : '#e6c98a'
    const INK = '#3a1808'  // 거친 ink outline

    // ── 1. anchor — 평면 호루스의 눈 (단순 ring) ──
    // 외곽 ink ring + papyrus fill + ink pupil. 라디얼 그라디언트 X, 글로우 X.
    ctx.save()
    const ar = 12
    // 외곽 ink ring (두꺼운 stroke)
    ctx.fillStyle = INK
    ctx.beginPath(); ctx.arc(drag.ax, drag.ay, ar, 0, Math.PI * 2); ctx.fill()
    // 안쪽 papyrus
    ctx.fillStyle = '#e6c98a'
    ctx.beginPath(); ctx.arc(drag.ax, drag.ay, ar - 3, 0, Math.PI * 2); ctx.fill()
    // pupil (중심 ink 점)
    ctx.fillStyle = INK
    ctx.beginPath(); ctx.arc(drag.ax, drag.ay, 3, 0, Math.PI * 2); ctx.fill()
    ctx.restore()

    if (dist < 2) return

    // ── 2. 드래그 직선 — 평면 단색 (ink 외곽 + heat fill) ──
    // 그라디언트 X, shadowBlur X. 두꺼운 단색만.
    ctx.save()
    ctx.lineCap = 'butt'   // 벽화 톤 — round 말고 직각
    // 외곽 ink
    ctx.strokeStyle = INK
    ctx.lineWidth = 9
    ctx.beginPath(); ctx.moveTo(drag.ax, drag.ay); ctx.lineTo(drag.x, drag.y); ctx.stroke()
    // 본선 단색
    ctx.strokeStyle = fillColor
    ctx.lineWidth = 5
    ctx.beginPath(); ctx.moveTo(drag.ax, drag.ay); ctx.lineTo(drag.x, drag.y); ctx.stroke()
    ctx.restore()

    // ── 3. 현재 마우스 — 평면 과녁 (3-ring 단색) ──
    // 외곽 ink + papyrus + heat + ink pupil. 글로우/십자선/펄스 X.
    ctx.save()
    const mr = 14
    ctx.fillStyle = INK
    ctx.beginPath(); ctx.arc(drag.x, drag.y, mr, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#e6c98a'
    ctx.beginPath(); ctx.arc(drag.x, drag.y, mr - 2.5, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = fillColor
    ctx.beginPath(); ctx.arc(drag.x, drag.y, mr - 6, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = INK
    ctx.beginPath(); ctx.arc(drag.x, drag.y, 2.5, 0, Math.PI * 2); ctx.fill()
    ctx.restore()

    // ── 4. 발사 방향 — 평면 점선 + 평면 화살촉 ──
    // chevron 흐름 애니메이션 X. 정적 dash만.
    const len = 90 + power * 160
    const ex = drag.ax + Math.cos(launchAngle) * len
    const ey = drag.ay + Math.sin(launchAngle) * len
    ctx.save()
    ctx.lineCap = 'butt'
    ctx.setLineDash([10, 8])
    ctx.strokeStyle = INK
    ctx.lineWidth = 6
    ctx.beginPath(); ctx.moveTo(drag.ax, drag.ay); ctx.lineTo(ex, ey); ctx.stroke()
    ctx.strokeStyle = fillColor
    ctx.lineWidth = 3
    ctx.beginPath(); ctx.moveTo(drag.ax, drag.ay); ctx.lineTo(ex, ey); ctx.stroke()
    ctx.setLineDash([])
    ctx.restore()

    // 화살촉 — 평면 삼각형 (단색 fill + ink outline). 그라디언트/하이라이트 X.
    ctx.save()
    ctx.translate(ex, ey)
    ctx.rotate(launchAngle)
    ctx.fillStyle = fillColor
    ctx.strokeStyle = INK
    ctx.lineWidth = 2.5
    ctx.lineJoin = 'miter'
    ctx.beginPath()
    ctx.moveTo(2, 0); ctx.lineTo(-20, -11); ctx.lineTo(-20, 11); ctx.closePath()
    ctx.fill(); ctx.stroke()
    ctx.restore()

    // ── 5. 각도/거리 텍스트 — 단순 ink stroke + papyrus fill ──
    const midX = (drag.ax + drag.x) / 2
    const midY = (drag.ay + drag.y) / 2
    const perpLen = Math.hypot(dx, dy) || 1
    const perpX = -dy / perpLen
    const perpY = dx / perpLen
    const angleTextX = midX + perpX * 22
    const angleTextY = midY + perpY * 22

    ctx.save()
    ctx.font = `700 16px ${FONT_NUMERIC}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 4
    ctx.lineJoin = 'round'
    const angleStr = `${launchDeg >= 0 ? '+' : ''}${launchDeg.toFixed(1)}°`
    ctx.strokeStyle = INK
    ctx.strokeText(angleStr, angleTextX, angleTextY)
    ctx.fillStyle = '#e6c98a'
    ctx.fillText(angleStr, angleTextX, angleTextY)
    const distStr = dist.toFixed(1)
    ctx.font = `700 14px ${FONT_NUMERIC}`
    ctx.strokeStyle = INK
    ctx.strokeText(distStr, drag.ax, drag.ay - 24)
    ctx.fillStyle = power >= 0.99 ? '#3a5a8a' : '#e6c98a'
    ctx.fillText(distStr, drag.ax, drag.ay - 24)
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
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineJoin = 'round'
      // 표적 종류별 popup — kind에 맞는 색/크기. star=가장 큼 + lapis, moon=중간 + silver, sun=기본 gold.
      const label = `+${a.popupScore}`
      const isStar = a.popupKind === 'star'
      const isMoon = a.popupKind === 'moon'
      const fontSize = isStar ? 30 : isMoon ? 24 : 20
      const fillColor = isStar ? '#5a8ad4' : isMoon ? '#e0e8f0' : COLOR.goldHi
      ctx.font = `900 ${fontSize}px ${FONT_NUMERIC}`
      ctx.lineWidth = 4
      ctx.strokeStyle = '#3a1808'
      ctx.strokeText(label, a.x, a.y + offsetY)
      ctx.fillStyle = fillColor
      ctx.fillText(label, a.x, a.y + offsetY)
      ctx.restore()
    }
  }

  // 드래그 정보 패널용 derived — anchor 기준 vector (Stickman Archer 패턴).
  // ref에서 읽되 forceTick이 매번 re-render 트리거하므로 최신 값 보장.
  const dragNow = dragRef.current
  const dragInfo = dragNow
    ? (() => {
        const dx = dragNow.x - dragNow.ax
        const dy = dragNow.y - dragNow.ay
        const raw = Math.hypot(dx, dy)
        const dist = Math.min(MAX_DRAG_DIST, raw)
        const power = dist / MAX_DRAG_DIST
        const angleRad = Math.atan2(-dy, -dx)
        const angleDeg = Math.round((angleRad * 180) / Math.PI)
        return { power, angleDeg, raw }
      })()
    : null

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <canvas
        ref={canvasRef}
        width={CANVAS_W}
        height={CANVAS_H}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{
          // width/height auto + max 100% + aspect-ratio — 비율 유지하며 컨테이너 안 가장 크게.
          // 이전 width/height 100% 동시 + aspect-ratio = aspect-ratio 무시되어 stretch.
          width: 'auto', height: 'auto',
          maxWidth: '100%', maxHeight: '100%',
          aspectRatio: '16 / 9',
          display: 'block',
          margin: '0 auto',
          cursor: paused ? 'default' : 'crosshair',
          touchAction: 'none',
          userSelect: 'none',
        }}
      />
      <style>{RA_FALL_PANEL_CSS}</style>
      {/* 드래그 정보 패널 — 이집트 papyrus 카르투시 스타일.
          Cinzel(영문/숫자) + 한글 라벨, 골드 베벨 + glow, fully scoped. */}
      {dragInfo && (
        <div className={`rafall-cartouche${dragInfo.power >= 0.99 ? ' is-max' : ''}`}>
          <div className="rafall-cartouche__inner">
            <div className="rafall-cartouche__cell">
              <span className="rafall-cartouche__label">ANGLE</span>
              <span className="rafall-cartouche__num">
                {dragInfo.angleDeg >= 0 ? '+' : ''}{dragInfo.angleDeg}
                <span className="rafall-cartouche__unit">°</span>
              </span>
            </div>
            <div className="rafall-cartouche__divider" />
            <div className="rafall-cartouche__cell rafall-cartouche__cell--power">
              <span className="rafall-cartouche__label">POWER</span>
              <span className="rafall-cartouche__num">
                {Math.round(dragInfo.power * 100)}
                <span className="rafall-cartouche__unit">%</span>
              </span>
              <div className="rafall-cartouche__bar">
                <div
                  className="rafall-cartouche__bar-fill"
                  style={{ width: `${dragInfo.power * 100}%` }}
                />
                <div className="rafall-cartouche__bar-shine" />
              </div>
            </div>
          </div>
          <span className="rafall-cartouche__corner rafall-cartouche__corner--tl" />
          <span className="rafall-cartouche__corner rafall-cartouche__corner--tr" />
          <span className="rafall-cartouche__corner rafall-cartouche__corner--bl" />
          <span className="rafall-cartouche__corner rafall-cartouche__corner--br" />
        </div>
      )}
    </div>
  )
}

// ── RA_FALL 패널 CSS — 벽화체(Fresco) 톤 ──
// 평면 papyrus + 거친 ink outline. 글로우/펄스/shimmer/그라디언트 제거.
// 단색 fill, 단순 fade-in만. 모서리 ornament는 hieroglyph 모티브 유지.
const RA_FALL_PANEL_CSS = `
@keyframes rafall-cartouche-in {
  0%   { opacity: 0; }
  100% { opacity: 1; }
}
.rafall-cartouche {
  position: absolute;
  top: 18px;
  left: 50%;
  transform: translateX(-50%);
  pointer-events: none;
  z-index: 5;
  animation: rafall-cartouche-in 160ms ease-out both;
}
.rafall-cartouche__inner {
  display: flex;
  gap: 22px;
  align-items: stretch;
  padding: 10px 28px;
  /* 풍화 papyrus 단색 베이스 */
  background: #e6c98a;
  /* 카르투시 — 좌우 둥글게 잘린 모양 */
  border-radius: 28px / 50%;
  /* 거친 ink outline: 단일 두꺼운 검정 보더 + 안쪽 미세한 reddish ink */
  border: 3px solid #3a1808;
  box-shadow:
    inset 0 0 0 1.5px #c9a767,
    inset 0 0 0 3px #e6c98a;
}
.rafall-cartouche.is-max .rafall-cartouche__inner {
  background: #e6c98a;
  border-color: #3a5a8a;
}
.rafall-cartouche__cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 72px;
}
.rafall-cartouche__cell--power { min-width: 110px; }
.rafall-cartouche__label {
  font-family: 'Cinzel', 'Malgun Gothic', serif;
  font-weight: 700;
  font-size: 10px;
  letter-spacing: 0.32em;
  text-transform: uppercase;
  color: #5a2a10;
  margin-bottom: 2px;
}
.rafall-cartouche__num {
  font-family: 'Cinzel', 'DotGothic16', monospace;
  font-weight: 900;
  font-size: 26px;
  line-height: 1;
  color: #3a1808;
  letter-spacing: 0.02em;
}
.rafall-cartouche.is-max .rafall-cartouche__num {
  color: #3a5a8a;
}
.rafall-cartouche__unit {
  font-size: 16px;
  font-weight: 700;
  margin-left: 1px;
  opacity: 0.75;
}
.rafall-cartouche__divider {
  width: 2px;
  align-self: stretch;
  background: #3a1808;
  opacity: 0.55;
}
.rafall-cartouche__bar {
  position: relative;
  width: 100px;
  height: 7px;
  margin-top: 5px;
  background: #c9a767;
  border-radius: 0;
  overflow: hidden;
  border: 1.5px solid #3a1808;
}
.rafall-cartouche__bar-fill {
  height: 100%;
  background: #3a1808;
  transition: width 60ms linear;
}
.rafall-cartouche.is-max .rafall-cartouche__bar-fill {
  background: #3a5a8a;
}
.rafall-cartouche__bar-shine { display: none; }
/* 모서리 hieroglyph 마커 — 단순 검정 사각 점 */
.rafall-cartouche__corner {
  position: absolute;
  width: 6px;
  height: 6px;
  background: #3a1808;
  border-radius: 0;
}
.rafall-cartouche__corner--tl { top: -3px;    left: 18px; }
.rafall-cartouche__corner--tr { top: -3px;    right: 18px; }
.rafall-cartouche__corner--bl { bottom: -3px; left: 18px; }
.rafall-cartouche__corner--br { bottom: -3px; right: 18px; }
`


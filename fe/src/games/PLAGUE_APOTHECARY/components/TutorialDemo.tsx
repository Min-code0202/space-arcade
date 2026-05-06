import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { COLOR, FONT_DISPLAY, FONT_NUMERIC } from '../tokens'
import { PLAGUE_APOTHECARY_ASSETS } from '../assets'

/**
 * PLAGUE 미니 데모 — 핵심 메커니즘 4초 루프 재생.
 *
 * 1) 약병 4×2 = 8개 (값 미리 정해 합 12 만들 수 있게)
 * 2) 0~1.5s: 빈 그리드만, TARGET=12 표시
 * 3) 1.5~2.6s: 드래그 사각형이 우측 상단 4개 영역에 그려짐 (점선)
 * 4) 2.6~3.2s: success flash + 그 영역 약병 fade out
 * 5) 3.2~4s: 비어있다가 reset
 */

const LOOP_MS = 4000
const COLS = 4
const ROWS = 2
const CELL = 36
const GAP = 4

// 합 = 12로 떨어지는 우측 상단 4셀 (값 5, 4, 1, 2)
const VALUES = [
  [3, 7, 5, 4],
  [6, 2, 1, 2],
] as const

// 사라질 셀 좌표 (col, row)
const SELECTED = new Set([
  '2,0', '3,0',
  '2,1', '3,1',
])

const TARGET = 12

export function TutorialDemo() {
  const [loopKey, setLoopKey] = useState(0)
  const [stage, setStage] = useState<'idle' | 'drag' | 'flash' | 'cleared'>('idle')

  useEffect(() => {
    let cancelled = false
    const tick = (s: typeof stage, delay: number) =>
      window.setTimeout(() => { if (!cancelled) setStage(s) }, delay)
    const timers = [
      tick('idle',    0),
      tick('drag',    1500),
      tick('flash',   2600),
      tick('cleared', 3200),
    ]
    const restart = window.setTimeout(() => {
      if (cancelled) return
      setStage('idle')
      setLoopKey((k) => k + 1)
    }, LOOP_MS)
    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
      clearTimeout(restart)
    }
  }, [loopKey])

  const stageW = COLS * CELL + (COLS - 1) * GAP
  const stageH = ROWS * CELL + (ROWS - 1) * GAP

  // 우측 4셀의 bounding rect (col 2-3 × row 0-1)
  const dragLeft   = 2 * (CELL + GAP)
  const dragTop    = 0
  const dragWidth  = 2 * CELL + GAP
  const dragHeight = 2 * CELL + GAP

  return (
    <div style={{
      position: 'relative',
      width: stageW + 24, height: stageH + 56,
      padding: '12px',
      background: 'linear-gradient(180deg, rgba(26,15,10,0.88), rgba(8,4,4,0.94))',
      border: `1px solid ${COLOR.amber}`,
      borderRadius: 8,
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
    }}>
      {/* mini HUD: SUMMA / TARGET */}
      <div style={{
        display: 'flex', alignItems: 'baseline', gap: 6,
        fontFamily: FONT_DISPLAY,
      }}>
        <span style={{ fontSize: 9, color: COLOR.amber, letterSpacing: 2 }}>SUMMA</span>
        <span style={{
          fontFamily: FONT_NUMERIC, fontSize: 22, fontWeight: 700,
          color: COLOR.amberHi,
          textShadow: '0 0 10px rgba(255,208,96,0.5)',
        }}>{TARGET}</span>
        <span style={{ fontSize: 9, color: COLOR.amber, opacity: 0.6 }}>dram</span>
      </div>

      {/* 그리드 */}
      <div style={{
        position: 'relative',
        width: stageW, height: stageH,
      }}>
        {/* 약병들 */}
        <AnimatePresence>
          {Array.from({ length: ROWS }).flatMap((_, r) =>
            Array.from({ length: COLS }).map((_, c) => {
              const value = VALUES[r][c]
              const key = `${c},${r}`
              const removed = stage === 'cleared' && SELECTED.has(key)
              if (removed) return null
              return (
                <motion.img
                  key={`${loopKey}-${key}`}
                  src={PLAGUE_APOTHECARY_ASSETS.vials[value]}
                  alt=""
                  draggable={false}
                  initial={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.6, y: 12, transition: { duration: 0.4 } }}
                  style={{
                    position: 'absolute',
                    left: c * (CELL + GAP),
                    top:  r * (CELL + GAP),
                    width: CELL, height: CELL,
                    objectFit: 'contain',
                    pointerEvents: 'none',
                    filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.7))',
                  }}
                />
              )
            }),
          )}
        </AnimatePresence>

        {/* 드래그 사각형 (점선) */}
        <AnimatePresence>
          {stage === 'drag' && (
            <motion.div
              key={`drag-${loopKey}`}
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              style={{
                position: 'absolute',
                left: dragLeft, top: dragTop,
                width: dragWidth, height: dragHeight,
                border: `2px dashed ${COLOR.amberHi}`,
                background: 'rgba(255,208,96,0.12)',
                borderRadius: 4,
                pointerEvents: 'none',
                boxShadow: '0 0 12px rgba(255,208,96,0.45)',
              }}
            />
          )}
        </AnimatePresence>

        {/* 성공 flash */}
        <AnimatePresence>
          {stage === 'flash' && (
            <motion.div
              key={`flash-${loopKey}`}
              initial={{ opacity: 1, scale: 1 }}
              animate={{ opacity: 0, scale: 1.08 }}
              transition={{ duration: 0.5 }}
              style={{
                position: 'absolute',
                left: dragLeft, top: dragTop,
                width: dragWidth, height: dragHeight,
                border: `3px solid ${COLOR.amberHi}`,
                background: 'rgba(255,208,96,0.28)',
                borderRadius: 4,
                pointerEvents: 'none',
                boxShadow: '0 0 24px rgba(255,208,96,0.75)',
              }}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

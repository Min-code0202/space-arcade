import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { AppleCell } from './AppleCell'
import {
  GRID_COLS, GRID_ROWS, TARGET_SUM,
} from '../game/constants'
import { evaluateSelection, generateGrid, type Grid } from '../game/grid'

interface AppleGridProps {
  seed: number
  onScoreChange: (removedCount: number) => void
  paused: boolean
}

export function AppleGrid({ seed, onScoreChange, paused }: AppleGridProps) {
  const [grid, setGrid] = useState<Grid>(() => generateGrid(seed))
  const containerRef = useRef<HTMLDivElement>(null)
  const [cellSize, setCellSize] = useState(40)

  // 드래그 상태 — 시작/현재 셀 좌표 (col, row)
  const [dragStart, setDragStart] = useState<{ col: number; row: number } | null>(null)
  const [dragEnd,   setDragEnd]   = useState<{ col: number; row: number } | null>(null)

  // 시드 변경 시 그리드 재생성
  useEffect(() => {
    setGrid(generateGrid(seed))
    setDragStart(null)
    setDragEnd(null)
  }, [seed])

  // 컨테이너 크기에 따른 cellSize 자동 조정 (10×17 비율 안에서 가장 큰 정사각형)
  useEffect(() => {
    if (!containerRef.current) return
    const ro = new ResizeObserver(() => {
      const el = containerRef.current
      if (!el) return
      const w = el.clientWidth
      const h = el.clientHeight
      const sizeByW = w / GRID_COLS
      const sizeByH = h / GRID_ROWS
      setCellSize(Math.floor(Math.min(sizeByW, sizeByH)))
    })
    ro.observe(containerRef.current)
    return () => ro.disconnect()
  }, [])

  // 마우스 이벤트 → 셀 좌표
  const cellAtClient = (clientX: number, clientY: number) => {
    const el = containerRef.current
    if (!el) return null
    const rect = el.getBoundingClientRect()
    const col = Math.floor((clientX - rect.left) / cellSize)
    const row = Math.floor((clientY - rect.top) / cellSize)
    if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return null
    return { col, row }
  }

  const onMouseDown = (e: React.MouseEvent) => {
    if (paused) return
    const cell = cellAtClient(e.clientX, e.clientY)
    if (!cell) return
    setDragStart(cell)
    setDragEnd(cell)
  }

  const onMouseMove = (e: React.MouseEvent) => {
    if (!dragStart) return
    const cell = cellAtClient(e.clientX, e.clientY)
    if (cell) setDragEnd(cell)
  }

  const onMouseUp = () => {
    if (!dragStart || !dragEnd) {
      setDragStart(null); setDragEnd(null)
      return
    }
    const result = evaluateSelection(grid, dragStart.col, dragStart.row, dragEnd.col, dragEnd.row)
    if (result.sum === TARGET_SUM && result.apples.length > 0) {
      // 합 = 10 → 사과 제거
      const newGrid = grid.map((a) =>
        result.apples.find((sel) => sel.col === a.col && sel.row === a.row)
          ? { ...a, removed: true }
          : a,
      )
      setGrid(newGrid)
      const removedCount = newGrid.filter((a) => a.removed).length
      onScoreChange(removedCount)
    }
    setDragStart(null); setDragEnd(null)
  }

  // 드래그 중 highlight된 셀 set + 현재 합
  const highlight = useMemo(() => {
    if (!dragStart || !dragEnd) return { keys: new Set<string>(), sum: 0, isValid: false }
    const result = evaluateSelection(grid, dragStart.col, dragStart.row, dragEnd.col, dragEnd.row)
    const keys = new Set(result.apples.map((a) => `${a.col},${a.row}`))
    return { keys, sum: result.sum, isValid: result.sum === TARGET_SUM, bounds: result.bounds }
  }, [dragStart, dragEnd, grid])

  // 드래그 사각형 overlay 좌표
  const dragRect = useMemo(() => {
    if (!dragStart || !dragEnd) return null
    const c1 = Math.min(dragStart.col, dragEnd.col)
    const c2 = Math.max(dragStart.col, dragEnd.col)
    const r1 = Math.min(dragStart.row, dragEnd.row)
    const r2 = Math.max(dragStart.row, dragEnd.row)
    return {
      left: c1 * cellSize,
      top: r1 * cellSize,
      width: (c2 - c1 + 1) * cellSize,
      height: (r2 - r1 + 1) * cellSize,
    }
  }, [dragStart, dragEnd, cellSize])

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        ref={containerRef}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseUp}
        style={{
          position: 'relative',
          width: cellSize * GRID_COLS,
          height: cellSize * GRID_ROWS,
          maxWidth: '100%',
          maxHeight: '100%',
          background: 'linear-gradient(135deg, #f5e6c8 0%, #e8d4a8 100%)',
          borderRadius: 12,
          boxShadow: 'inset 0 2px 8px rgba(0,0,0,0.15), 0 4px 16px rgba(0,0,0,0.4)',
          cursor: paused ? 'default' : 'crosshair',
          userSelect: 'none',
        }}
      >
        {/* 사과들 */}
        <AnimatePresence>
          {grid.map((apple) => (
            <AppleCell
              key={`${apple.col},${apple.row}`}
              apple={apple}
              highlighted={highlight.keys.has(`${apple.col},${apple.row}`)}
              cellSize={cellSize}
            />
          ))}
        </AnimatePresence>

        {/* 드래그 사각형 overlay */}
        {dragRect && (
          <div
            style={{
              position: 'absolute',
              left: dragRect.left,
              top: dragRect.top,
              width: dragRect.width,
              height: dragRect.height,
              border: `3px solid ${highlight.isValid ? '#80ff80' : '#ffd060'}`,
              background: highlight.isValid
                ? 'rgba(128,255,128,0.18)'
                : 'rgba(255,208,96,0.12)',
              borderRadius: 6,
              pointerEvents: 'none',
              boxShadow: highlight.isValid
                ? '0 0 16px rgba(128,255,128,0.6)'
                : '0 0 12px rgba(255,208,96,0.4)',
              transition: 'border-color 80ms, background 80ms, box-shadow 80ms',
            }}
          >
            {/* 합계 표시 — 사각형 우상단 */}
            <div style={{
              position: 'absolute',
              top: -28, right: 0,
              padding: '2px 10px',
              borderRadius: 4,
              background: highlight.isValid ? '#80ff80' : '#3a2818',
              color: highlight.isValid ? '#1a3010' : '#ffd060',
              fontFamily: 'monospace',
              fontSize: 14, fontWeight: 800,
              boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
            }}>
              {highlight.sum} {highlight.isValid && '✓'}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

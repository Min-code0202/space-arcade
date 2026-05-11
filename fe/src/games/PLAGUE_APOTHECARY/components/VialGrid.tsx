import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { VialCell } from './VialCell'
import { GRID_COLS, GRID_ROWS } from '../game/constants'
import { evaluateSelection, generateGrid, type Grid } from '../game/grid'
import { playCraftSfx, playFailSfx } from '../game/sfx'

interface VialGridProps {
  seed: number
  /** 현재 페이즈의 TARGET 합 — App에서 시간 기반으로 동적 변경. */
  currentTarget: number
  onScoreChange: (removedCount: number) => void
  paused: boolean
  /** 새로고침 재합류 — 제거된 약병 좌표를 localStorage에 보존하는 키. */
  persistKey?: string | null
}

export function VialGrid({ seed, currentTarget, onScoreChange, paused, persistKey }: VialGridProps) {
  const [grid, setGrid] = useState<Grid>(() => {
    const fresh = generateGrid(seed)
    // 새로고침 재합류 — 보존된 제거 좌표 복원.
    if (persistKey) {
      try {
        const saved = localStorage.getItem(persistKey)
        if (saved) {
          const parsed = JSON.parse(saved) as unknown
          if (Array.isArray(parsed)) {
            const removedSet = new Set(
              parsed
                .filter((p): p is { c: number; r: number } =>
                  Boolean(p) &&
                  typeof p === 'object' &&
                  typeof (p as { c?: unknown }).c === 'number' &&
                  typeof (p as { r?: unknown }).r === 'number',
                )
                .map((p) => `${p.c},${p.r}`),
            )
            return fresh.map((v) =>
              removedSet.has(`${v.col},${v.row}`) ? { ...v, removed: true } : v,
            )
          }
        }
      } catch {
        // silent
      }
    }
    return fresh
  })
  // wrapperRef: 100%/100% 외부 div (사이즈 cellSize 의존 X) — ResizeObserver 대상.
  // containerRef: cellSize에 의존한 내부 grid div — 마우스 이벤트 좌표 변환용.
  const wrapperRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [cellSize, setCellSize] = useState(0)

  const [dragStart, setDragStart] = useState<{ col: number; row: number } | null>(null)
  const [dragEnd,   setDragEnd]   = useState<{ col: number; row: number } | null>(null)

  // mouseup 결과 flash — success / fail
  const [lastResult, setLastResult] = useState<
    | { kind: 'success' | 'fail'; bounds: { c1: number; c2: number; r1: number; r2: number } }
    | null
  >(null)
  useEffect(() => {
    if (!lastResult) return
    const t = setTimeout(() => setLastResult(null), 350)
    return () => clearTimeout(t)
  }, [lastResult])

  // seed 변경 시 grid 재생성 — 단, 초기 mount는 useState initializer가 이미 처리(복원 포함)했으므로 스킵.
  // 안 그러면 초기 렌더 후 이 effect가 fresh grid로 덮어써서 localStorage 복원 무효화.
  const initialSeedRef = useRef(seed)
  useEffect(() => {
    if (seed === initialSeedRef.current) return
    initialSeedRef.current = seed
    setGrid(generateGrid(seed))
    setDragStart(null); setDragEnd(null); setLastResult(null)
  }, [seed])

  // 새로고침 재합류 — 초기 grid에 복원된 제거 약병이 있으면 mount 직후 1회 onScoreChange 호출.
  // 이게 없으면 App의 removedCount가 0인 채로 BE에 publish되어 점수가 0으로 덮어써짐.
  const initialReportRef = useRef(false)
  useEffect(() => {
    if (initialReportRef.current) return
    initialReportRef.current = true
    const initialRemoved = grid.filter((v) => v.removed).length
    if (initialRemoved > 0) {
      onScoreChange(initialRemoved)
    }
    // 의도적으로 빈 deps — mount 직후 1회만.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // wrapper 사이즈 → cellSize 계산 (containerRef는 cellSize에 의존하므로 self-observe 시 0에 갇힘 → wrapper 관찰).
  useEffect(() => {
    if (!wrapperRef.current) return
    const computeCell = () => {
      const el = wrapperRef.current
      if (!el) return
      const w = el.clientWidth
      const h = el.clientHeight
      if (w <= 0 || h <= 0) return    // mount 직후 0×0 race 방지
      const next = Math.floor(Math.min(w / GRID_COLS, h / GRID_ROWS))
      if (next > 0) setCellSize(next)
    }
    computeCell()    // 초기 1회 즉시 계산
    const ro = new ResizeObserver(computeCell)
    ro.observe(wrapperRef.current)
    return () => ro.disconnect()
  }, [])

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
    setDragStart(cell); setDragEnd(cell)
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
    // 단일 셀 클릭(드래그 X)은 무시 — 사용자가 mousedown 후 바로 mouseup하면
    // dragStart===dragEnd, 단일 vial이 우연히 TARGET 합과 일치할 때 의도치 않게 사라지는 버그 방지.
    // 의도된 처방은 항상 드래그(여러 셀)로 구성되어야 함.
    if (dragStart.col === dragEnd.col && dragStart.row === dragEnd.row) {
      setDragStart(null); setDragEnd(null)
      return
    }
    const result = evaluateSelection(grid, dragStart.col, dragStart.row, dragEnd.col, dragEnd.row)
    if (result.sum === currentTarget && result.vials.length > 0) {
      // 합 = TARGET → 처방 완성, 약병 제거 + success flash + craft SFX
      const newGrid = grid.map((v) =>
        result.vials.find((sel) => sel.col === v.col && sel.row === v.row)
          ? { ...v, removed: true }
          : v,
      )
      setGrid(newGrid)
      const removedCount = newGrid.filter((v) => v.removed).length
      onScoreChange(removedCount)
      // 새로고침 재합류 대비 — 제거 좌표 보존.
      if (persistKey) {
        try {
          const removedCoords = newGrid
            .filter((v) => v.removed)
            .map((v) => ({ c: v.col, r: v.row }))
          localStorage.setItem(persistKey, JSON.stringify(removedCoords))
        } catch {
          // silent
        }
      }
      setLastResult({ kind: 'success', bounds: result.bounds })
      playCraftSfx()
    } else if (result.vials.length > 0) {
      // 비어있지 않은데 합 ≠ TARGET → fail flash + buzz
      setLastResult({ kind: 'fail', bounds: result.bounds })
      playFailSfx()
    }
    setDragStart(null); setDragEnd(null)
  }

  const highlightKeys = useMemo(() => {
    if (!dragStart || !dragEnd) return new Set<string>()
    const result = evaluateSelection(grid, dragStart.col, dragStart.row, dragEnd.col, dragEnd.row)
    return new Set(result.vials.map((v) => `${v.col},${v.row}`))
  }, [dragStart, dragEnd, grid])

  const dragRect = useMemo(() => {
    if (!dragStart || !dragEnd) return null
    const c1 = Math.min(dragStart.col, dragEnd.col)
    const c2 = Math.max(dragStart.col, dragEnd.col)
    const r1 = Math.min(dragStart.row, dragEnd.row)
    const r2 = Math.max(dragStart.row, dragEnd.row)
    return {
      left: c1 * cellSize, top: r1 * cellSize,
      width: (c2 - c1 + 1) * cellSize, height: (r2 - r1 + 1) * cellSize,
    }
  }, [dragStart, dragEnd, cellSize])

  return (
    <div
      ref={wrapperRef}
      style={{
        position: 'relative', width: '100%', height: '100%',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      {cellSize === 0 ? null : (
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
          maxWidth: '100%', maxHeight: '100%',
          // 약방 책상 위 작업 영역 — 배경 일러스트가 비치도록 반투명 다크 + 가벼운 amber 테두리
          background: 'linear-gradient(135deg, rgba(26,15,10,0.58) 0%, rgba(10,6,6,0.72) 100%)',
          borderRadius: 8,
          border: '1px solid rgba(212,160,106,0.32)',
          boxShadow: 'inset 0 2px 14px rgba(0,0,0,0.55), 0 8px 32px rgba(0,0,0,0.85)',
          cursor: paused ? 'default' : 'crosshair',
          userSelect: 'none',
        }}
      >
        {/* 약병들 */}
        <AnimatePresence>
          {grid.map((vial) => (
            <VialCell
              key={`${vial.col},${vial.row}`}
              vial={vial}
              highlighted={highlightKeys.has(`${vial.col},${vial.row}`)}
              cellSize={cellSize}
            />
          ))}
        </AnimatePresence>

        {/* 드래그 중 — amber/gold 점선 + 따뜻한 글로우 (약방 등불 톤) */}
        {dragRect && (
          <div
            style={{
              position: 'absolute',
              left: dragRect.left, top: dragRect.top,
              width: dragRect.width, height: dragRect.height,
              border: '2px dashed #ffd060',
              background: 'rgba(255,208,96,0.10)',
              borderRadius: 4,
              pointerEvents: 'none',
              boxShadow: '0 0 16px rgba(255,208,96,0.55), inset 0 0 14px rgba(212,160,106,0.18)',
              animation: 'vialDragPulse 1.6s ease-in-out infinite',
            }}
          />
        )}

        {/* mouseup 결과 flash — success: 황금 (조제 완성), fail: 봉랍 빨강 */}
        {lastResult && (
          <div
            style={{
              position: 'absolute',
              left: lastResult.bounds.c1 * cellSize,
              top: lastResult.bounds.r1 * cellSize,
              width: (lastResult.bounds.c2 - lastResult.bounds.c1 + 1) * cellSize,
              height: (lastResult.bounds.r2 - lastResult.bounds.r1 + 1) * cellSize,
              border: `4px solid ${lastResult.kind === 'success' ? '#ffd060' : '#8a1818'}`,
              background: lastResult.kind === 'success'
                ? 'rgba(255,208,96,0.28)'
                : 'rgba(138,24,24,0.32)',
              borderRadius: 4,
              pointerEvents: 'none',
              boxShadow: lastResult.kind === 'success'
                ? '0 0 32px rgba(255,208,96,0.8), inset 0 0 18px rgba(212,160,106,0.4)'
                : '0 0 24px rgba(138,24,24,0.7), inset 0 0 14px rgba(60,8,8,0.5)',
              animation: 'vialFlash 380ms ease-out forwards',
            }}
          />
        )}

        <style>{`
          @keyframes vialFlash {
            0%   { opacity: 1; transform: scale(1); }
            100% { opacity: 0; transform: scale(1.05); }
          }
          @keyframes vialDragPulse {
            0%, 100% {
              box-shadow: 0 0 16px rgba(255,208,96,0.55), inset 0 0 14px rgba(212,160,106,0.18);
            }
            50% {
              box-shadow: 0 0 26px rgba(255,208,96,0.85), inset 0 0 20px rgba(212,160,106,0.30);
            }
          }
        `}</style>
      </div>
      )}
    </div>
  )
}

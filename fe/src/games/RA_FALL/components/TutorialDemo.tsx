import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { COLOR, FONT_NUMERIC, FONT_DISPLAY } from '../tokens'

/**
 * RA_FALL 미니 데모 — 핵심 메커니즘 6초 루프 재생.
 *
 * 1) 0~1.0s: idle (활만, 마우스 커서 천천히 anchor로 진입)
 * 2) 1.0~2.8s: mousedown → 드래그 (anchor → 좌하단 마우스 직선)
 * 3) 2.8~3.2s: release — 직선 사라짐
 * 4) 3.2~4.4s: 화살이 활에서 우상단 표적으로 포물선 비행 (드래그 반대 방향)
 * 5) 4.4~5.2s: 명중 + "+10" popup
 * 6) 5.2~6.0s: 표적 fade + reset
 */
const LOOP_MS = 6000

const W = 280
const H = 158
const BOW_X = 36
const BOW_Y = 110
const TARGET_X = 230
const TARGET_Y = 56
// 화살은 활(36,110) → 표적(230,56) 우상단으로 발사. 그러려면 드래그 vector는 좌하단 방향.
// anchor를 화면 중앙쯤 두고 → 마우스가 좌하로 드래그 → 화살 우상으로 발사.
const ANCHOR_X = 180
const ANCHOR_Y = 56
const MOUSE_END_X = 130    // 좌측으로 드래그 (anchor의 왼쪽)
const MOUSE_END_Y = 110    // 살짝 아래

type Stage = 'idle' | 'drag' | 'release' | 'flying' | 'hit' | 'cleared'

export function TutorialDemo() {
  const [loopKey, setLoopKey] = useState(0)
  const [stage, setStage] = useState<Stage>('idle')

  useEffect(() => {
    let cancelled = false
    const tick = (s: Stage, delay: number) =>
      window.setTimeout(() => { if (!cancelled) setStage(s) }, delay)
    const timers = [
      tick('idle',     0),
      tick('drag',     1000),
      tick('release',  2800),
      tick('flying',   3200),
      tick('hit',      4400),
      tick('cleared',  5200),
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

  // drag stage에서 mouse가 anchor → MOUSE_END로 보간
  // 0.6s ~ 1.6s 동안 (1초). framer-motion이 알아서.

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      style={{
        width: '100%', height: 'auto', maxWidth: 320,
        background: 'linear-gradient(180deg, #2a1810 0%, #0a0604 100%)',
        border: `1px solid ${COLOR.gold}`,
        borderRadius: 6,
        display: 'block',
      }}
    >
      {/* 표적 (좌상단) */}
      <AnimatePresence>
        {stage !== 'cleared' && (
          <motion.g
            key={`target-${loopKey}`}
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.4 } }}
            style={{ transformOrigin: `${TARGET_X}px ${TARGET_Y}px` }}
          >
            {/* outer ellipse (papyrus) */}
            <ellipse cx={TARGET_X} cy={TARGET_Y} rx={11} ry={20} fill="#e6c98a" stroke="#3a1808" strokeWidth={1.5} />
            {/* bull (gold) */}
            <ellipse cx={TARGET_X} cy={TARGET_Y} rx={5.5} ry={10} fill="#d4a857" stroke="#3a1808" strokeWidth={1} />
            {/* center dot */}
            <circle cx={TARGET_X} cy={TARGET_Y} r={1.5} fill="#3a1808" />
          </motion.g>
        )}
      </AnimatePresence>

      {/* 활 (좌측 고정) */}
      <g>
        {/* 활 본체 D자 */}
        <path
          d={`M ${BOW_X} ${BOW_Y - 18} A 18 18 0 0 1 ${BOW_X} ${BOW_Y + 18}`}
          fill="none" stroke={COLOR.gold} strokeWidth={3} strokeLinecap="round"
        />
        {/* 시위 */}
        <line
          x1={BOW_X} y1={BOW_Y - 18}
          x2={BOW_X + (stage === 'drag' || stage === 'release' ? 5 : 1)} y2={BOW_Y}
          stroke="#f5dfa6" strokeWidth={1}
        />
        <line
          x1={BOW_X + (stage === 'drag' || stage === 'release' ? 5 : 1)} y1={BOW_Y}
          x2={BOW_X} y2={BOW_Y + 18}
          stroke="#f5dfa6" strokeWidth={1}
        />
      </g>

      {/* 드래그 직선 — anchor 위치 → mouse 위치 (drag/release 단계) */}
      <AnimatePresence>
        {(stage === 'drag' || stage === 'release') && (
          <motion.g key={`drag-${loopKey}`}>
            {/* anchor marker (작은 동그라미) */}
            <circle cx={ANCHOR_X} cy={ANCHOR_Y} r={4} fill="#1a0e08" />
            <circle cx={ANCHOR_X} cy={ANCHOR_Y} r={2.5} fill={COLOR.goldHi} />
            {/* drag line — anchor → 현재 mouse */}
            <motion.line
              x1={ANCHOR_X} y1={ANCHOR_Y}
              initial={{ x2: ANCHOR_X, y2: ANCHOR_Y }}
              animate={{ x2: MOUSE_END_X, y2: MOUSE_END_Y }}
              transition={{ duration: 1.6, ease: 'easeOut' }}
              stroke={COLOR.goldHi}
              strokeWidth={2.5}
              strokeLinecap="round"
            />
            {/* 마우스 위치 따라 움직이는 마우스 커서 + marker */}
            <motion.g
              initial={{ x: 0, y: 0 }}
              animate={{ x: MOUSE_END_X - ANCHOR_X, y: MOUSE_END_Y - ANCHOR_Y }}
              transition={{ duration: 1.6, ease: 'easeOut' }}
              style={{ transformOrigin: `${ANCHOR_X}px ${ANCHOR_Y}px` }}
            >
              {/* 마우스 marker */}
              <circle cx={ANCHOR_X} cy={ANCHOR_Y} r={5} fill="#1a0e08" />
              <circle cx={ANCHOR_X} cy={ANCHOR_Y} r={3.5} fill={COLOR.goldHi} />
              {/* 손가락/커서 아이콘 (작은 화살표) */}
              <path
                d={`M ${ANCHOR_X + 6} ${ANCHOR_Y + 3} L ${ANCHOR_X + 14} ${ANCHOR_Y + 8} L ${ANCHOR_X + 10} ${ANCHOR_Y + 10} L ${ANCHOR_X + 12} ${ANCHOR_Y + 16} L ${ANCHOR_X + 9} ${ANCHOR_Y + 17} L ${ANCHOR_X + 7} ${ANCHOR_Y + 11} L ${ANCHOR_X + 4} ${ANCHOR_Y + 14} Z`}
                fill="#fff" stroke="#1a0e08" strokeWidth={0.8}
              />
            </motion.g>
          </motion.g>
        )}
      </AnimatePresence>

      {/* 비행 화살 — flying 단계에서 활 → 표적으로 포물선 */}
      <AnimatePresence>
        {(stage === 'flying' || stage === 'hit') && (
          <motion.g key={`arrow-${loopKey}`}>
            {/* 포물선 path — 활(BOW_X, BOW_Y) → 표적(TARGET_X, TARGET_Y), 살짝 위로 솟음 */}
            <motion.g
              initial={{ offsetDistance: '0%' }}
              animate={{ offsetDistance: '100%' }}
              transition={{ duration: 1.2, ease: 'easeOut' }}
              style={{
                offsetPath: `path('M ${BOW_X} ${BOW_Y} Q ${(BOW_X + TARGET_X) / 2} ${Math.min(BOW_Y, TARGET_Y) - 30} ${TARGET_X} ${TARGET_Y}')`,
                offsetRotate: 'auto',
              }}
            >
              {/* 화살 — 가로 직사각 + 촉 */}
              <line x1={-10} y1={0} x2={5} y2={0} stroke="#3a1808" strokeWidth={2} strokeLinecap="round" />
              <polygon points="5,0 0,-3 0,3" fill={COLOR.goldHi} stroke="#1a0e08" strokeWidth={0.5} />
              <polygon points="-10,-3 -7,0 -10,3" fill={COLOR.goldHi} />
            </motion.g>
          </motion.g>
        )}
      </AnimatePresence>

      {/* 명중 시 +10 popup */}
      <AnimatePresence>
        {(stage === 'hit' || stage === 'cleared') && (
          <motion.text
            key={`popup-${loopKey}`}
            x={TARGET_X}
            y={TARGET_Y - 24}
            initial={{ opacity: 0, y: TARGET_Y - 18 }}
            animate={{ opacity: 1, y: TARGET_Y - 36 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
            textAnchor="middle"
            fontFamily={FONT_NUMERIC}
            fontSize={13}
            fontWeight={900}
            fill={COLOR.goldHi}
            stroke="#1a0e08"
            strokeWidth={3}
            paintOrder="stroke"
          >
            +10
          </motion.text>
        )}
      </AnimatePresence>

      {/* 좌상단 단계 라벨 (디버그 X — 최종 fade-in 라벨) */}
      <text
        x={6} y={12}
        fontFamily={FONT_DISPLAY}
        fontSize={8}
        fill={COLOR.gold}
        opacity={0.6}
        letterSpacing="2"
      >
        {stage === 'idle' || stage === 'drag' ? 'DRAG ANYWHERE'
          : stage === 'release' ? 'RELEASE'
          : stage === 'flying' ? 'FLY'
          : 'HIT'}
      </text>
    </svg>
  )
}

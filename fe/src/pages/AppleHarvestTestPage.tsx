// TEMPORARY — APPLE_HARVEST 게임 메커니즘 QA용 테스트 페이지.
// BE 없이 AppleGrid + HUD만 직접 마운트해 드래그/합/제거/타이머 동작 검증.
// 확인 후 이 파일 + App.tsx의 /test/apple-harvest 라우트 삭제.
//
// 접근: localhost:5173/test/apple-harvest
import { useEffect, useRef, useState } from 'react'
import { AppleGrid } from '../games/APPLE_HARVEST/components/AppleGrid'
import { HUD } from '../games/APPLE_HARVEST/components/HUD'
import { APPLE_COUNT, ROUND_DURATION_MS } from '../games/APPLE_HARVEST/game/constants'

export default function AppleHarvestTestPage() {
  const [seed, setSeed] = useState(12345)
  const [seedInput, setSeedInput] = useState('12345')
  const [duration, setDuration] = useState(ROUND_DURATION_MS)
  const [durationInput, setDurationInput] = useState(String(ROUND_DURATION_MS / 1000))
  const [removed, setRemoved] = useState(0)
  const [remaining, setRemaining] = useState(duration)
  const [runId, setRunId] = useState(0)
  const startedAtRef = useRef(performance.now())

  // seed 또는 runId 변경 → 게임 리셋
  useEffect(() => {
    setRemoved(0)
    startedAtRef.current = performance.now()
    setRemaining(duration)
  }, [seed, runId, duration])

  // wall-clock 타이머
  useEffect(() => {
    const tick = () => {
      const elapsed = performance.now() - startedAtRef.current
      setRemaining(Math.max(0, duration - elapsed))
    }
    const id = window.setInterval(tick, 100)
    return () => clearInterval(id)
  }, [seed, runId, duration])

  const restart = () => {
    setRunId((n) => n + 1)
  }

  const applySeed = () => {
    const n = Number(seedInput)
    if (Number.isFinite(n)) setSeed(n)
  }

  const applyDuration = () => {
    const n = Number(durationInput)
    if (Number.isFinite(n) && n >= 5 && n <= 600) setDuration(n * 1000)
  }

  const isOver = remaining <= 0
  const isUrgent = remaining <= 10000 && !isOver

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: 'linear-gradient(180deg, #2a1810 0%, #1a0f08 100%)',
      color: '#fff',
      display: 'flex', flexDirection: 'column',
    }}>
      {/* 컨트롤 바 */}
      <div style={{
        padding: '10px 18px',
        borderBottom: '1px solid rgba(255,255,255,0.1)',
        display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap',
        fontSize: 12, fontFamily: 'monospace',
      }}>
        <strong style={{ color: '#ffd060' }}>APPLE_HARVEST QA (TEMPORARY)</strong>
        <span style={{ opacity: 0.5 }}>|</span>

        <label>
          seed:&nbsp;
          <input
            type="number"
            value={seedInput}
            onChange={(e) => setSeedInput(e.target.value)}
            onBlur={applySeed}
            onKeyDown={(e) => { if (e.key === 'Enter') applySeed() }}
            style={{ width: 100, padding: '2px 6px', background: '#222', color: '#fff', border: '1px solid #555', borderRadius: 3 }}
          />
        </label>

        <label>
          duration:&nbsp;
          <input
            type="number"
            value={durationInput}
            min={5} max={600}
            onChange={(e) => setDurationInput(e.target.value)}
            onBlur={applyDuration}
            onKeyDown={(e) => { if (e.key === 'Enter') applyDuration() }}
            style={{ width: 60, padding: '2px 6px', background: '#222', color: '#fff', border: '1px solid #555', borderRadius: 3 }}
          />
          s
        </label>

        <button
          onClick={restart}
          style={{
            padding: '4px 14px', borderRadius: 4,
            background: '#ffd060', color: '#000', border: 'none',
            fontWeight: 700, cursor: 'pointer',
          }}
        >
          ▶ Restart
        </button>

        <button
          onClick={() => setSeed(Math.floor(Math.random() * 1_000_000) + 1)}
          style={{
            padding: '4px 12px', borderRadius: 4,
            background: 'rgba(255,255,255,0.1)', color: '#fff', border: '1px solid rgba(255,255,255,0.2)',
            cursor: 'pointer',
          }}
        >
          🎲 Random seed
        </button>

        <span style={{ marginLeft: 'auto', opacity: 0.6 }}>
          현재: seed={seed}, removed={removed}/{APPLE_COUNT}, remaining={(remaining / 1000).toFixed(1)}s
          {isOver && <span style={{ color: '#80ff80', marginLeft: 8 }}>✓ 종료</span>}
          {isUrgent && <span style={{ color: '#ff6060', marginLeft: 8 }}>⚠ 마지막 10초</span>}
        </span>
      </div>

      {/* 16:9 게임 박스 (실제 GamePage와 동일 비율) */}
      <div style={{
        flex: 1,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 12,
        containerType: 'size',
        minHeight: 0,
      }}>
        <div style={{
          position: 'relative',
          aspectRatio: '16 / 9',
          width: 'min(100cqw, calc(100cqh * 16 / 9))',
          height: 'min(100cqh, calc(100cqw * 9 / 16))',
          overflow: 'hidden',
          boxShadow: '0 0 40px rgba(0,0,0,0.7)',
          borderRadius: 8,
        }}>
          <HUD remainingMs={remaining} removedCount={removed} totalCount={APPLE_COUNT} />
          <div style={{
            position: 'absolute',
            top: 64, left: 16, right: 16, bottom: 16,
          }}>
            <AppleGrid
              key={`${seed}-${runId}`}
              seed={seed}
              onScoreChange={setRemoved}
              paused={isOver}
            />
          </div>

          {/* 종료 오버레이 */}
          {isOver && (
            <div style={{
              position: 'absolute', inset: 0,
              background: 'rgba(0,0,0,0.7)',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              gap: 16, zIndex: 20,
            }}>
              <p style={{ fontSize: 14, opacity: 0.6, letterSpacing: 4, margin: 0 }}>SCORE</p>
              <p style={{ fontSize: 64, fontWeight: 800, color: '#80ff80', margin: 0 }}>
                {removed}
              </p>
              <p style={{ fontSize: 14, opacity: 0.7, margin: 0 }}>
                {APPLE_COUNT - removed}개 남음 ({((removed / APPLE_COUNT) * 100).toFixed(1)}%)
              </p>
              <button
                onClick={restart}
                style={{
                  marginTop: 12,
                  padding: '10px 28px', borderRadius: 6,
                  background: '#ffd060', color: '#000', border: 'none',
                  fontWeight: 800, fontSize: 16, cursor: 'pointer',
                }}
              >
                다시하기
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Client } from '@stomp/stompjs'
import { AppleGrid } from './components/AppleGrid'
import { HUD } from './components/HUD'
import { APPLE_COUNT, ROUND_DURATION_MS } from './game/constants'
import { useMinigameSync, useScheduledFlowStart } from '../../lib/minigameSync'
import WaitingForOthers from '../../components/WaitingForOthers'
import type { RankEntry } from '../../types/game'

interface AppProps {
  roomId: string
  myNickname: string
  socket: Client | null
  onEnd: (score: number, finalRanking?: RankEntry[]) => void
}

interface AppleStartPayload {
  matchId: string
  serverNow: number
  scheduledStartAt: number
  seed: number
}

function normalizeAppleStart(raw: unknown): AppleStartPayload | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const matchId = typeof r.matchId === 'string' ? r.matchId : null
  const serverNow = typeof r.serverNow === 'number' ? r.serverNow : null
  const scheduledStartAt = typeof r.scheduledStartAt === 'number' ? r.scheduledStartAt : null
  const seed = typeof r.seed === 'number' ? r.seed : null
  if (matchId === null || serverNow === null || scheduledStartAt === null || seed === null) return null
  return { matchId, serverNow, scheduledStartAt, seed }
}

interface LiveRanking {
  rank: number
  score: number
  participants: RankEntry[]
}

export default function App({ roomId, myNickname: _myNickname, socket, onEnd }: AppProps) {
  const [fallbackSeed] = useState(() => Math.floor(Math.random() * 1_000_000) + 1)
  const [removedCount, setRemovedCount] = useState(0)
  const [remainingMs, setRemainingMs] = useState(ROUND_DURATION_MS)
  const [, setLiveRanking] = useState<LiveRanking | null>(null)
  const liveRankingRef = useRef<LiveRanking | null>(null)
  const startTimeRef = useRef<number | null>(null)
  const endSentRef = useRef(false)

  // BE START 라이프사이클 (DASH/HEX 동일 패턴)
  const matchInfo = useMinigameSync({
    startEvent: 'APPLE_HARVEST_START',
    socket,
    roomId,
    normalize: normalizeAppleStart,
    extraEvents: {
      APPLE_HARVEST_RANKING_UPDATE: (payload: unknown) => {
        setLiveRanking(payload as LiveRanking)
        liveRankingRef.current = payload as LiveRanking
      },
    },
  })

  const seed = matchInfo?.seed ?? fallbackSeed
  const flowStarted = useScheduledFlowStart(matchInfo)

  // 게임 시작 시각 고정 (flowStarted true가 된 시점)
  useEffect(() => {
    if (flowStarted && startTimeRef.current === null) {
      startTimeRef.current = performance.now()
    }
  }, [flowStarted])

  // 타이머 — wall-clock 기반 (탭 백그라운드 throttling 회피)
  useEffect(() => {
    if (!flowStarted) return
    const tick = () => {
      if (startTimeRef.current === null) return
      const elapsed = performance.now() - startTimeRef.current
      const left = Math.max(0, ROUND_DURATION_MS - elapsed)
      setRemainingMs(left)
      if (left <= 0 && !endSentRef.current) {
        endSentRef.current = true
        // 게임 종료 — raw score = 제거한 사과 수
        socket?.publish({
          destination: `/app/room/${roomId}`,
          body: JSON.stringify({
            eventType: 'APPLE_HARVEST_END_MINIGAME',
            payload: { score: removedCount },
          }),
        })
        onEnd?.(removedCount, liveRankingRef.current?.participants)
      }
    }
    const id = window.setInterval(tick, 100)
    return () => clearInterval(id)
  }, [flowStarted, removedCount, socket, roomId, onEnd])

  // 점수 변동 시 BE에 SCORE_UPDATE 송신 (라이브 랭킹용)
  const onScoreChange = useCallback((newCount: number) => {
    setRemovedCount(newCount)
    if (!socket || !roomId) return
    socket.publish({
      destination: `/app/room/${roomId}`,
      body: JSON.stringify({
        eventType: 'APPLE_HARVEST_SCORE_UPDATE',
        payload: { score: newCount, sentAt: new Date().toISOString() },
      }),
    })
  }, [socket, roomId])

  return (
    <div style={{
      width: '100%', height: '100%',
      background: 'linear-gradient(180deg, #2a1810 0%, #1a0f08 100%)',
      overflow: 'hidden',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      containerType: 'size',
    }}>
      <div style={{
        position: 'relative',
        aspectRatio: '16 / 9',
        width: 'min(100cqw, calc(100cqh * 16 / 9))',
        height: 'min(100cqh, calc(100cqw * 9 / 16))',
        overflow: 'hidden',
        boxShadow: '0 0 40px rgba(0,0,0,0.7)',
      }}>
        {!flowStarted ? (
          <WaitingForOthers />
        ) : (
          <>
            <HUD
              remainingMs={remainingMs}
              removedCount={removedCount}
              totalCount={APPLE_COUNT}
            />
            <div style={{
              position: 'absolute',
              top: 64, left: 16, right: 16, bottom: 16,
            }}>
              <AppleGrid
                seed={seed}
                onScoreChange={onScoreChange}
                paused={remainingMs <= 0}
              />
            </div>
          </>
        )}
      </div>
    </div>
  )
}

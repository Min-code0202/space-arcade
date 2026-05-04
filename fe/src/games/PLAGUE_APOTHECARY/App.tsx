import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Client, IMessage } from '@stomp/stompjs'
import { VialGrid } from './components/VialGrid'
import { HUD } from './components/HUD'
import { Tutorial } from './components/Tutorial'
import { Countdown } from './components/Countdown'
import { LiveRanking, type LiveRankingEntry } from './components/LiveRanking'
import { FinalRankingModal } from './components/FinalRankingModal'
import { VIAL_COUNT, ROUND_DURATION_MS } from './game/constants'
import {
  buildTargetSequence,
  currentPhaseIndex,
  timeUntilNextPhase,
} from './game/targetSequence'
import bgmUrl from './assets/bgm_new.mp3?url'
import {
  useMinigameSync,
  useScheduledFlowStart,
  type MinigameStartCommon,
} from '../../lib/minigameSync'
import WaitingForOthers from '../../components/WaitingForOthers'
import type { RankEntry } from '../../types/game'

const ERROR_QUEUE = '/user/queue/errors'
const ROOM_DEST = (roomId: string) => `/app/room/${roomId}`

const PLAGUE_EVENTS = {
  START: 'PLAGUE_APOTHECARY_START',
  SCORE_UPDATE: 'PLAGUE_APOTHECARY_SCORE_UPDATE',
  END_MINIGAME: 'PLAGUE_APOTHECARY_END_MINIGAME',
  RANKING_UPDATE: 'PLAGUE_APOTHECARY_RANKING_UPDATE',
  FINAL_RANKING: 'PLAGUE_APOTHECARY_FINAL_RANKING',
  ERROR: 'PLAGUE_APOTHECARY_ERROR',
} as const

const SCORE_SEND_INTERVAL_MS = 1000
const COUNTDOWN_STEPS = ['3', '2', '1', '시작'] as const
const COUNTDOWN_STEP_MS = 1000
const COUNTDOWN_TOTAL_MS = COUNTDOWN_STEPS.length * COUNTDOWN_STEP_MS
const BGM_TARGET_VOL = 0.35

interface PlagueMatchInfo extends MinigameStartCommon {
  seed: number
}

function normalizePlagueStart(raw: unknown): PlagueMatchInfo | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const matchId = typeof r.matchId === 'string' ? r.matchId : null
  const serverNow = typeof r.serverNow === 'number' ? r.serverNow : null
  const scheduledStartAt = typeof r.scheduledStartAt === 'number' ? r.scheduledStartAt : null
  const seed = typeof r.seed === 'number' ? r.seed : null
  if (matchId === null || serverNow === null || scheduledStartAt === null || seed === null) return null
  return { matchId, serverNow, scheduledStartAt, seed }
}

interface RankingUpdatePayload {
  participants: LiveRankingEntry[]
  updatedAt?: string
}

function parseEnvelope(body: string): { key: string; payload: unknown } | null {
  try {
    const parsed = JSON.parse(body) as {
      eventType?: unknown
      type?: unknown
      payload?: unknown
    }
    const eventType = typeof parsed.eventType === 'string' ? parsed.eventType : undefined
    const type = typeof parsed.type === 'string' ? parsed.type : undefined
    const key = eventType ?? type
    if (!key) return null
    return { key, payload: parsed.payload }
  } catch {
    return null
  }
}

interface AppProps {
  roomId: string
  myNickname: string
  socket: Client | null
  onEnd: (score: number, finalRanking?: RankEntry[]) => void
}

export default function App({ roomId, myNickname, socket, onEnd }: AppProps) {
  const playerName = myNickname?.trim() || '나'

  const [removedCount, setRemovedCount] = useState(0)
  const [remainingMs, setRemainingMs] = useState(ROUND_DURATION_MS)
  const [countdownLabel, setCountdownLabel] = useState<string | null>(COUNTDOWN_STEPS[0])
  const [serverRanking, setServerRanking] = useState<RankingUpdatePayload | null>(null)
  const [finalRanking, setFinalRanking] = useState<LiveRankingEntry[] | null>(null)

  const playStartRef = useRef<number | null>(null)
  const endSentRef = useRef(false)
  const pendingScoreRef = useRef<number | null>(null)
  const lastSentScoreRef = useRef<number | null>(null)
  const bgmRef = useRef<HTMLAudioElement | null>(null)

  // BE START + 라이프사이클
  const matchInfoFromSync = useMinigameSync<PlagueMatchInfo>({
    startEvent: PLAGUE_EVENTS.START,
    socket,
    roomId,
    normalize: normalizePlagueStart,
    extraEvents: {
      [PLAGUE_EVENTS.RANKING_UPDATE]: (payload) =>
        setServerRanking(payload as RankingUpdatePayload),
      [PLAGUE_EVENTS.FINAL_RANKING]: (payload) => {
        const r = payload as { participants?: LiveRankingEntry[] }
        if (r?.participants) setFinalRanking(r.participants)
      },
    },
  })

  // DEV: 소켓 없으면 mock matchInfo 주입 (PLUM_BLOSSOM과 동일 패턴)
  const [devMatchInfo, setDevMatchInfo] = useState<PlagueMatchInfo | null>(null)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    if (socket?.connected) return
    if (matchInfoFromSync || devMatchInfo) return
    const now = Date.now()
    setDevMatchInfo({
      matchId: 'dev-plague',
      serverNow: now,
      scheduledStartAt: now + 2000,
      seed: Math.floor(Math.random() * 1_000_000) + 1,
    })
  }, [socket, matchInfoFromSync, devMatchInfo])

  const matchInfo = matchInfoFromSync ?? devMatchInfo
  const seed = matchInfo?.seed ?? 0
  const flowStarted = useScheduledFlowStart(matchInfo)

  // 시드 → 페이즈별 TARGET 시퀀스
  const targetSequence = useMemo(() => buildTargetSequence(seed), [seed])
  const totalElapsedMs = ROUND_DURATION_MS - remainingMs
  const currentPhase = currentPhaseIndex(totalElapsedMs)
  const currentTarget = targetSequence[currentPhase] ?? targetSequence[0] ?? 10
  const phaseRemainingMs = timeUntilNextPhase(totalElapsedMs)

  // 에러 채널
  useEffect(() => {
    if (!socket || !roomId) return
    const onError = (message: IMessage) => {
      const env = parseEnvelope(message.body)
      if (!env || env.key !== PLAGUE_EVENTS.ERROR) return
      const payload = env.payload as { code?: string; message?: string } | undefined
      console.error(
        `[PLAGUE_APOTHECARY] server error ${payload?.code ?? 'UNKNOWN'}: ${payload?.message ?? '알 수 없는 오류'}`,
      )
    }
    const sub = socket.subscribe(ERROR_QUEUE, onError)
    return () => sub.unsubscribe()
  }, [socket, roomId])

  // 카운트다운
  useEffect(() => {
    if (!flowStarted) return
    let cancelled = false
    const timers: number[] = []
    COUNTDOWN_STEPS.forEach((label, i) => {
      timers.push(window.setTimeout(() => {
        if (!cancelled) setCountdownLabel(label)
      }, i * COUNTDOWN_STEP_MS))
    })
    timers.push(window.setTimeout(() => {
      if (!cancelled) {
        setCountdownLabel(null)
        playStartRef.current = performance.now()
      }
    }, COUNTDOWN_TOTAL_MS))
    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
    }
  }, [flowStarted])

  // 게임 타이머
  useEffect(() => {
    if (!flowStarted || playStartRef.current === null) return
    const tick = () => {
      if (playStartRef.current === null) return
      const elapsed = performance.now() - playStartRef.current
      const left = Math.max(0, ROUND_DURATION_MS - elapsed)
      setRemainingMs(left)
      if (left <= 0 && !endSentRef.current) {
        endSentRef.current = true
        const payload = { score: removedCount }
        if (socket?.connected && roomId) {
          socket.publish({
            destination: ROOM_DEST(roomId),
            body: JSON.stringify({
              eventType: PLAGUE_EVENTS.END_MINIGAME,
              payload,
            }),
          })
          // BE의 GAME_INTERMEDIATE_RANK가 GamePage 전환 처리 — onEnd는 fallback으로 7s 후만 호출.
          window.setTimeout(() => {
            onEnd?.(removedCount, finalRanking ?? serverRanking?.participants)
          }, 7000)
        } else {
          // DEV: 소켓 없을 때 mock final ranking + onEnd 7s 지연
          window.setTimeout(() => {
            onEnd?.(removedCount, finalRanking ?? serverRanking?.participants)
          }, 7000)
        }
      }
    }
    const id = window.setInterval(tick, 100)
    return () => clearInterval(id)
  }, [flowStarted, countdownLabel, removedCount, socket, roomId, onEnd, finalRanking, serverRanking])

  // 점수 throttled broadcast (1s)
  useEffect(() => {
    if (!socket || !roomId) return
    const interval = window.setInterval(() => {
      const pending = pendingScoreRef.current
      if (pending === null || !socket.connected) return
      if (lastSentScoreRef.current === pending) return
      socket.publish({
        destination: ROOM_DEST(roomId),
        body: JSON.stringify({
          eventType: PLAGUE_EVENTS.SCORE_UPDATE,
          payload: { score: pending, sentAt: new Date().toISOString() },
        }),
      })
      lastSentScoreRef.current = pending
    }, SCORE_SEND_INTERVAL_MS)
    return () => clearInterval(interval)
  }, [socket, roomId])

  // BGM — Audio 인스턴스 생성. autoplay 정책: 첫 user gesture 시 재생 보장.
  useEffect(() => {
    const a = new Audio(bgmUrl)
    a.loop = true
    a.volume = 0
    bgmRef.current = a
    return () => {
      a.pause()
      a.src = ''
      bgmRef.current = null
    }
  }, [])

  const isCountingDown = countdownLabel !== null
  const playStarted = flowStarted && !isCountingDown && remainingMs > 0
  const isGameOver = flowStarted && !isCountingDown && remainingMs <= 0

  // BGM fade in/out + autoplay 실패 시 첫 클릭에서 재시도
  useEffect(() => {
    const a = bgmRef.current
    if (!a) return
    if (playStarted) {
      const startPlayback = () => {
        a.play().catch(() => {
          // autoplay 차단 — 첫 user gesture에서 재시도
          const retry = () => {
            a.play().catch(() => { /* ignore */ })
            window.removeEventListener('pointerdown', retry)
            window.removeEventListener('keydown', retry)
          }
          window.addEventListener('pointerdown', retry, { once: true })
          window.addEventListener('keydown', retry, { once: true })
        })
      }
      startPlayback()
      const id = window.setInterval(() => {
        if (!bgmRef.current) return
        const next = Math.min(BGM_TARGET_VOL, bgmRef.current.volume + 0.04)
        bgmRef.current.volume = next
        if (next >= BGM_TARGET_VOL) clearInterval(id)
      }, 80)
      return () => clearInterval(id)
    } else if (isGameOver && a.volume > 0) {
      const id = window.setInterval(() => {
        if (!bgmRef.current) return
        const next = Math.max(0, bgmRef.current.volume - 0.05)
        bgmRef.current.volume = next
        if (next <= 0) {
          bgmRef.current.pause()
          clearInterval(id)
        }
      }, 80)
      return () => clearInterval(id)
    }
  }, [playStarted, isGameOver])

  const onScoreChange = useCallback((newCount: number) => {
    setRemovedCount(newCount)
    pendingScoreRef.current = newCount
  }, [])

  const liveRanking = serverRanking?.participants ?? null

  if (!matchInfo || !flowStarted) {
    return (
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        <WaitingForOthers />
      </div>
    )
  }

  return (
    <div style={{
      position: 'relative',
      width: '100%', height: '100%',
      background: `
        radial-gradient(ellipse at center, rgba(40,22,14,0.85) 0%, rgba(8,4,4,0.95) 70%, #050202 100%),
        linear-gradient(135deg, #1a0e08 0%, #0a0606 60%, #050202 100%)
      `,
      overflow: 'hidden',
    }}>
      <HUD
        remainingMs={remainingMs}
        removedCount={removedCount}
        totalCount={VIAL_COUNT}
        currentTarget={currentTarget}
        currentPhase={currentPhase}
        phaseRemainingMs={phaseRemainingMs}
        totalElapsedMs={totalElapsedMs}
        totalDurationMs={ROUND_DURATION_MS}
      />

      <div style={{
        position: 'absolute',
        top: 64, left: 200, right: 16, bottom: 16,
      }}>
        <VialGrid
          seed={seed}
          currentTarget={currentTarget}
          onScoreChange={onScoreChange}
          paused={!playStarted}
        />
      </div>

      <LiveRanking entries={liveRanking} myNickname={playerName} />

      {isCountingDown && (
        <>
          <div style={{
            position: 'absolute', inset: 0,
            background: 'rgba(2,1,1,0.55)',
            zIndex: 20,
            pointerEvents: 'none',
          }} />
          <Countdown label={countdownLabel} />
          <div style={{
            position: 'absolute', top: '52%', left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 25,
          }}>
            <Tutorial targetSequence={targetSequence} />
          </div>
        </>
      )}

      <FinalRankingModal
        open={isGameOver}
        myNickname={playerName}
        participants={finalRanking ?? liveRanking}
        myScore={removedCount}
      />
    </div>
  )
}

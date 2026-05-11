import { useCallback, useEffect, useRef, useState } from 'react'
import type { Client, IMessage } from '@stomp/stompjs'
import { BowGame } from './components/BowGame'
import { HUD } from './components/HUD'
import { Tutorial } from './components/Tutorial'
import { Countdown } from './components/Countdown'
import { LiveRanking, type LiveRankingEntry } from './components/LiveRanking'
import { FinalRankingModal } from './components/FinalRankingModal'
import { MuteToggle } from './components/MuteToggle'
import { ROUND_DURATION_MS } from './game/constants'
import { RA_FALL_SOUNDS } from './assets'
import {
  useMinigameSync, useScheduledFlowStart,
  type MinigameStartCommon,
} from '../../lib/minigameSync'
import WaitingForOthers from '../../components/WaitingForOthers'
import type { RankEntry } from '../../types/game'

const ERROR_QUEUE = '/user/queue/errors'
const ROOM_DEST = (roomId: string) => `/app/room/${roomId}`

const RA_EVENTS = {
  START: 'RA_FALL_START',
  SCORE_UPDATE: 'RA_FALL_SCORE_UPDATE',
  END_MINIGAME: 'RA_FALL_END_MINIGAME',
  RANKING_UPDATE: 'RA_FALL_RANKING_UPDATE',
  FINAL_RANKING: 'RA_FALL_FINAL_RANKING',
  ERROR: 'RA_FALL_ERROR',
} as const

const SCORE_SEND_INTERVAL_MS = 1000
// 튜토리얼 5s — 6s 데모 루프를 거의 한 바퀴 볼 수 있도록 (PLAGUE 3s보다 길게).
// 데모가 메커니즘 자체를 보여주기 때문에 텍스트는 짧고 시간으로 보완.
const TUTORIAL_PHASE_MS = 5000
const COUNTDOWN_STEPS = ['3', '2', '1'] as const
const COUNTDOWN_STEP_MS = 1000
const COUNTDOWN_TOTAL_MS = COUNTDOWN_STEPS.length * COUNTDOWN_STEP_MS
const TOTAL_INTRO_MS = TUTORIAL_PHASE_MS + COUNTDOWN_TOTAL_MS
const BGM_TARGET_VOL = 0.35

interface RaMatchInfo extends MinigameStartCommon { seed: number }

function normalizeStart(raw: unknown): RaMatchInfo | null {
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
    const parsed = JSON.parse(body) as { eventType?: unknown; type?: unknown; payload?: unknown }
    const eventType = typeof parsed.eventType === 'string' ? parsed.eventType : undefined
    const type = typeof parsed.type === 'string' ? parsed.type : undefined
    const key = eventType ?? type
    if (!key) return null
    return { key, payload: parsed.payload }
  } catch { return null }
}

interface AppProps {
  roomId: string
  myNickname: string
  socket: Client | null
  onEnd: (score: number, finalRanking?: RankEntry[]) => void
}

// socket nullable — /test/ra-fall 단독 테스트용. 검수 후 prod-only(socket: Client)로 되돌림.
// onEnd는 GameModuleProps 호환 위해 받지만 직접 호출 안 함 — 화면 전환은 BE GAME_INTERMEDIATE_RANK 처리.
export default function App({ roomId, myNickname, socket, onEnd: _onEnd }: AppProps) {
  const playerName = myNickname?.trim() || '나'

  const [score, setScore] = useState(0)
  // 콤보는 1부터 — 게임 시작 시 ×1 표시. 첫 명중 시 ×2로 증가, miss 시 ×1로 reset.
  const [combo, setCombo] = useState(1)
  const [remainingMs, setRemainingMs] = useState(ROUND_DURATION_MS)
  const [introPhase, setIntroPhase] = useState<'tutorial' | 'countdown' | 'play'>('tutorial')
  const [countdownLabel, setCountdownLabel] = useState<string | null>(null)
  const [serverRanking, setServerRanking] = useState<RankingUpdatePayload | null>(null)
  const [finalRanking, setFinalRanking] = useState<LiveRankingEntry[] | null>(null)

  const playStartRef = useRef<number | null>(null)
  const endSentRef = useRef(false)
  const pendingScoreRef = useRef<number>(0)
  const lastSentScoreRef = useRef<number | null>(null)
  const scoreRef = useRef(0)
  const bgmRef = useRef<HTMLAudioElement | null>(null)

  const matchInfoFromSync = useMinigameSync<RaMatchInfo>({
    startEvent: RA_EVENTS.START,
    socket, roomId,
    normalize: normalizeStart,
    extraEvents: {
      [RA_EVENTS.RANKING_UPDATE]: (payload) =>
        setServerRanking(payload as RankingUpdatePayload),
      [RA_EVENTS.FINAL_RANKING]: (payload) => {
        const r = payload as { participants?: LiveRankingEntry[] }
        if (r?.participants) setFinalRanking(r.participants)
      },
    },
  })

  // DEV mock matchInfo — /test/ra-fall 단독 테스트용. socket이 null이면 자동 mock 주입.
  // 검수 끝나면 이 블록 + AppProps의 socket nullable 둘 다 제거 → prod-only.
  const [devMatchInfo, setDevMatchInfo] = useState<RaMatchInfo | null>(null)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    if (socket?.connected) return
    if (matchInfoFromSync || devMatchInfo) return
    const now = Date.now()
    setDevMatchInfo({
      matchId: 'dev-ra',
      serverNow: now,
      scheduledStartAt: now + 1500,
      seed: Math.floor(Math.random() * 1_000_000) + 1,
    })
  }, [socket, matchInfoFromSync, devMatchInfo])

  const matchInfo = matchInfoFromSync ?? devMatchInfo
  const seed = matchInfo?.seed ?? 0
  const flowStarted = useScheduledFlowStart(matchInfo)

  // 에러 채널
  useEffect(() => {
    if (!socket || !roomId) return
    const onError = (m: IMessage) => {
      const env = parseEnvelope(m.body)
      if (!env || env.key !== RA_EVENTS.ERROR) return
      const p = env.payload as { code?: string; message?: string } | undefined
      console.error(`[RA_FALL] server error ${p?.code ?? 'UNKNOWN'}: ${p?.message ?? '알 수 없는 오류'}`)
    }
    const sub = socket.subscribe(ERROR_QUEUE, onError)
    return () => sub.unsubscribe()
  }, [socket, roomId])

  // intro + 게임 타이머 — wall-clock 기반 단일 tick (PLAGUE 패턴 일치)
  useEffect(() => {
    if (!flowStarted || !matchInfo) return
    const introStartAt = matchInfo.scheduledStartAt
    const playStartAt = introStartAt + TOTAL_INTRO_MS
    const playEndAt = playStartAt + ROUND_DURATION_MS
    playStartRef.current = playStartAt

    const tick = () => {
      const now = Date.now()
      const sinceIntro = now - introStartAt
      if (sinceIntro < TUTORIAL_PHASE_MS) {
        setIntroPhase('tutorial')
        setCountdownLabel(null)
        setRemainingMs(ROUND_DURATION_MS)
        return
      }
      if (sinceIntro < TOTAL_INTRO_MS) {
        setIntroPhase('countdown')
        const idx = Math.floor((sinceIntro - TUTORIAL_PHASE_MS) / COUNTDOWN_STEP_MS)
        setCountdownLabel(COUNTDOWN_STEPS[Math.min(idx, COUNTDOWN_STEPS.length - 1)])
        setRemainingMs(ROUND_DURATION_MS)
        return
      }
      setIntroPhase('play')
      setCountdownLabel(null)
      const left = Math.max(0, playEndAt - now)
      setRemainingMs(left)
      if (left <= 0 && !endSentRef.current) {
        endSentRef.current = true
        socket?.publish({
          destination: ROOM_DEST(roomId),
          body: JSON.stringify({
            eventType: RA_EVENTS.END_MINIGAME,
            payload: { score: scoreRef.current },
          }),
        })
      }
    }
    tick()
    const id = window.setInterval(tick, 100)
    return () => clearInterval(id)
  }, [flowStarted, matchInfo, socket, roomId])

  // 점수 throttled broadcast (1Hz)
  useEffect(() => {
    if (!socket || !roomId) return
    pendingScoreRef.current = 0
    lastSentScoreRef.current = null
    const interval = window.setInterval(() => {
      const pending = pendingScoreRef.current
      if (pending === null || !socket.connected) return
      if (lastSentScoreRef.current === pending) return
      socket.publish({
        destination: ROOM_DEST(roomId),
        body: JSON.stringify({
          eventType: RA_EVENTS.SCORE_UPDATE,
          payload: { score: pending, sentAt: new Date().toISOString() },
        }),
      })
      lastSentScoreRef.current = pending
    }, SCORE_SEND_INTERVAL_MS)
    return () => clearInterval(interval)
  }, [socket, roomId])

  // BGM
  useEffect(() => {
    const a = new Audio(RA_FALL_SOUNDS.bgm)
    a.loop = true
    a.volume = 0
    bgmRef.current = a
    return () => {
      a.pause()
      a.src = ''
      bgmRef.current = null
    }
  }, [])

  // BGM autoplay unlock — 브라우저 보안정책: 첫 사용자 제스처 전까진 audio 차단됨.
  // App mount 시 universal once-listener 부착 → 첫 클릭/키 입력에 즉시 a.play() 호출 → unlock.
  // bgmShouldPlay 시점이 사용자 클릭보다 빨라도/늦어도 OK (이미 재생 중이면 fade-in만 진행).
  useEffect(() => {
    const unlock = () => {
      const a = bgmRef.current
      if (a) a.play().catch(() => undefined)
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  const isTutorialPhase = introPhase === 'tutorial'
  const isCountingDown = introPhase === 'countdown'
  const isIntroActive = isTutorialPhase || isCountingDown
  const playStarted = flowStarted && introPhase === 'play' && remainingMs > 0
  const isGameOver = flowStarted && introPhase === 'play' && remainingMs <= 0

  // BGM — flowStarted(=튜토리얼 시작 시점)부터 재생. fade in/out + autoplay retry.
  // 이전엔 playStarted(intro 끝난 후)였는데 → 튜토리얼 6초 + 카운트 3초 동안 침묵.
  // 이제 튜토리얼부터 ambient BGM 깔리면서 분위기 즉시 형성.
  const bgmShouldPlay = flowStarted && !isGameOver
  useEffect(() => {
    const a = bgmRef.current
    if (!a) return
    const removers: Array<() => void> = []
    if (bgmShouldPlay) {
      a.play().catch(() => {
        const retry = () => { a.play().catch(() => undefined) }
        window.addEventListener('pointerdown', retry, { once: true })
        window.addEventListener('keydown', retry, { once: true })
        removers.push(
          () => window.removeEventListener('pointerdown', retry),
          () => window.removeEventListener('keydown', retry),
        )
      })
      const id = window.setInterval(() => {
        if (!bgmRef.current) return
        const next = Math.min(BGM_TARGET_VOL, bgmRef.current.volume + 0.04)
        bgmRef.current.volume = next
        if (next >= BGM_TARGET_VOL) clearInterval(id)
      }, 80)
      removers.push(() => clearInterval(id))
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
      removers.push(() => clearInterval(id))
    }
    return () => removers.forEach((off) => off())
  }, [bgmShouldPlay, isGameOver])

  const onScoreChange = useCallback((newScore: number, newCombo: number) => {
    setScore(newScore)
    setCombo(newCombo)
    pendingScoreRef.current = newScore
    scoreRef.current = newScore
  }, [])

  // DEV mock 랭킹 — /test/ra-fall 단독 테스트에서 LiveRanking + FinalRanking 시각 확인용.
  // socket이 없으면 가짜 5명 데이터 (내 점수 라이브 반영). 검수 후 제거.
  const isDevMock = import.meta.env.DEV && !socket
  const mockRanking: LiveRankingEntry[] | null = isDevMock
    ? (() => {
        const others = [
          { nickname: 'Khufu', score: Math.floor(score * 0.8 + 12) },
          { nickname: 'Nefertiti', score: Math.floor(score * 1.1 + 5) },
          { nickname: 'Ramses', score: Math.floor(score * 0.6 + 20) },
          { nickname: 'Cleopatra', score: Math.floor(score * 0.95 + 8) },
        ]
        const all = [...others, { nickname: playerName, score }]
        const sorted = [...all].sort((a, b) => b.score - a.score)
        return sorted.map((e, i) => ({ ...e, rank: i + 1 }))
      })()
    : null

  const liveRanking = serverRanking?.participants ?? mockRanking
  // BowGame이 사용할 elapsedMs (게임 시작 후 0~60000)
  const playElapsedMs = ROUND_DURATION_MS - remainingMs

  if (!matchInfo || !flowStarted) {
    return (
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        <WaitingForOthers />
      </div>
    )
  }

  return (
    <div style={{
      position: 'relative', width: '100%', height: '100%',
      // Dusk 톤 — 깊은 보라/네이비. bg(new_bg)와 컨테이너가 한 풍경처럼 이어짐.
      background: 'radial-gradient(ellipse at center, #2a1a4a 0%, #0a0612 100%)',
      overflow: 'hidden',
    }}>
      <HUD remainingMs={remainingMs} score={score} combo={combo} />

      {/* 캔버스 — HUD(상단) 아래 전체 면적. 좌측 LiveRanking은 오버레이로 덮음. */}
      <div style={{ position: 'absolute', top: '8cqh', left: 0, right: 0, bottom: 0 }}>
        <BowGame
          seed={seed}
          paused={!playStarted}
          elapsedMs={playElapsedMs}
          onScoreChange={onScoreChange}
        />
      </div>

      <LiveRanking entries={liveRanking} myNickname={playerName} />
      <MuteToggle bgm={bgmRef.current} />

      {/* intro dimmer — opacity transition으로 부드러운 fade-out */}
      <div style={{
        position: 'absolute', inset: 0,
        background: 'rgba(8,4,2,0.5)',
        backdropFilter: isIntroActive ? 'blur(2px)' : 'none',
        opacity: isIntroActive ? 1 : 0,
        transition: 'opacity 320ms ease-out, backdrop-filter 320ms ease-out',
        zIndex: 20, pointerEvents: 'none',
      }} />
      {isTutorialPhase && (
        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)', zIndex: 25,
        }}>
          <Tutorial />
        </div>
      )}
      {isCountingDown && <Countdown label={countdownLabel} />}

      <FinalRankingModal
        open={isGameOver}
        myNickname={playerName}
        participants={finalRanking ?? liveRanking}
        myScore={score}
      />
    </div>
  )
}

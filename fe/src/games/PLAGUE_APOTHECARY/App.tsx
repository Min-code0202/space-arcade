import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Client, IMessage } from '@stomp/stompjs'
import { VialGrid } from './components/VialGrid'
import { HUD } from './components/HUD'
import { Tutorial } from './components/Tutorial'
import { Countdown } from './components/Countdown'
import { LiveRanking, type LiveRankingEntry } from './components/LiveRanking'
import { FinalRankingModal } from './components/FinalRankingModal'
import { PhaseAnnounce } from './components/PhaseAnnounce'
import { MuteToggle } from './components/MuteToggle'
import { VIAL_COUNT, ROUND_DURATION_MS } from './game/constants'
import {
  buildTargetSequence,
  currentPhaseIndex,
  timeUntilNextPhase,
} from './game/targetSequence'
import { PLAGUE_APOTHECARY_ASSETS, PLAGUE_APOTHECARY_SOUNDS } from './assets'
import {
  useMinigameSync,
  useScheduledFlowStart,
  useServerClock,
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
// 시작 phase 6초: 처음 3s = Tutorial only (튜토리얼 충분히 읽도록), 다음 3s = 카운트(3→2→1)
const TUTORIAL_PHASE_MS = 5000
const COUNTDOWN_STEPS = ['3', '2', '1'] as const
const COUNTDOWN_STEP_MS = 1000
const COUNTDOWN_TOTAL_MS = COUNTDOWN_STEPS.length * COUNTDOWN_STEP_MS
const TOTAL_INTRO_MS = TUTORIAL_PHASE_MS + COUNTDOWN_TOTAL_MS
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
  socket: Client
  onEnd: (score: number, finalRanking?: RankEntry[]) => void
}

// onEnd는 GameModuleProps 호환을 위해 받지만 직접 호출 안 함 — 화면 전환은 BE의
// GAME_INTERMEDIATE_RANK 도착 시 GamePage가 GameModule을 unmount하면서 처리.
// (PLUM_BLOSSOM/HEXA 등 다른 게임도 동일 패턴)
export default function App({ roomId, myNickname, socket, onEnd: _onEnd }: AppProps) {
  const playerName = myNickname?.trim() || '나'

  const [removedCount, setRemovedCount] = useState(0)
  const [remainingMs, setRemainingMs] = useState(ROUND_DURATION_MS)
  // intro 2-phase 분리: 'tutorial'(3s) → 'countdown'(3s, 3→2→1) → 'play'
  const [introPhase, setIntroPhase] = useState<'tutorial' | 'countdown' | 'play'>('tutorial')
  const [countdownLabel, setCountdownLabel] = useState<string | null>(null)
  const [serverRanking, setServerRanking] = useState<RankingUpdatePayload | null>(null)
  const [finalRanking, setFinalRanking] = useState<LiveRankingEntry[] | null>(null)
  // 페이즈 전환 알림 — currentPhase 변경 시 1.6초 노출 후 자동 사라짐
  const [announcedPhase, setAnnouncedPhase] = useState<number | null>(null)

  const playStartRef = useRef<number | null>(null)
  const endSentRef = useRef(false)
  // pendingScore = 0으로 시드 → BE 라이브 랭킹에 시작 시점부터 본인 entry 등록 (한 번도 매치 못 만들어도)
  const pendingScoreRef = useRef<number>(0)
  const lastSentScoreRef = useRef<number | null>(null)
  // END_MINIGAME closure-lag 방지용 — 항상 최신 점수 보장
  const removedCountRef = useRef(0)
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

  const matchInfo = matchInfoFromSync
  const seed = matchInfo?.seed ?? 0
  const flowStarted = useScheduledFlowStart(matchInfo)

  // BE serverNow 기반 wall-clock 보정.
  const { getServerTime } = useServerClock(matchInfo)

  // 새로고침 재합류 — 제거된 약병 좌표를 매치별 localStorage 키에 보존.
  const persistKey = matchInfo
    ? `plague:vials:${matchInfo.scheduledStartAt}`
    : null

  // 시드 → 페이즈별 TARGET 시퀀스
  const targetSequence = useMemo(() => buildTargetSequence(seed), [seed])
  const totalElapsedMs = ROUND_DURATION_MS - remainingMs
  const currentPhase = currentPhaseIndex(totalElapsedMs)
  const currentTarget = targetSequence[currentPhase] ?? targetSequence[0] ?? 10
  const phaseRemainingMs = timeUntilNextPhase(totalElapsedMs)

  // 페이즈 변경 감지 → 1.6초 큰 알림. 첫 페이즈(0)는 카운트다운 직후라 노출 X.
  useEffect(() => {
    if (playStartRef.current === null) return
    if (currentPhase === 0) return
    setAnnouncedPhase(currentPhase + 1) // 1-based 표시
    const id = window.setTimeout(() => setAnnouncedPhase(null), 1600)
    return () => clearTimeout(id)
  }, [currentPhase])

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

  // intro + 게임 타이머를 wall-clock(scheduledStartAt + 절대 epoch) 기반 단일 tick으로 통합.
  // 늦게 mount해도 모든 클라이언트가 같은 페이즈/같은 종료 시각을 본다 → 점수 누락 race 차단.
  // (이전엔 mount 시점부터 6s 인트로 → 늦은 join은 6s 더 게임함 → BE GAME_INTERMEDIATE_RANK 도착 후 publish해 누락 가능)
  useEffect(() => {
    if (!flowStarted || !matchInfo) return
    const introStartAt = matchInfo.scheduledStartAt
    const playStartAt = introStartAt + TOTAL_INTRO_MS
    const playEndAt = playStartAt + ROUND_DURATION_MS
    playStartRef.current = playStartAt   // 다른 ref 비교용 (perf.now()와 다른 타임라인이지만 비교 안 함)

    const tick = () => {
      // BE 시각 기준으로 phase 계산 — FE 시계 skew로 인한 다른 사용자 대비 어긋남 방지.
      const now = getServerTime()
      const sinceIntro = now - introStartAt

      if (sinceIntro < TUTORIAL_PHASE_MS) {
        setIntroPhase('tutorial')
        setCountdownLabel(null)
        setRemainingMs(ROUND_DURATION_MS)
        return
      }
      if (sinceIntro < TOTAL_INTRO_MS) {
        setIntroPhase('countdown')
        const countIdx = Math.floor((sinceIntro - TUTORIAL_PHASE_MS) / COUNTDOWN_STEP_MS)
        setCountdownLabel(COUNTDOWN_STEPS[Math.min(countIdx, COUNTDOWN_STEPS.length - 1)])
        setRemainingMs(ROUND_DURATION_MS)
        return
      }
      // play
      setIntroPhase('play')
      setCountdownLabel(null)
      const left = Math.max(0, playEndAt - now)
      setRemainingMs(left)
      if (left <= 0 && !endSentRef.current) {
        endSentRef.current = true
        socket.publish({
          destination: ROOM_DEST(roomId),
          body: JSON.stringify({
            eventType: PLAGUE_EVENTS.END_MINIGAME,
            payload: { score: removedCountRef.current },
          }),
        })
        // 라운드 종료 — 다음 매치는 다른 scheduledStartAt → 다른 키. 보존본 정리.
        if (persistKey) {
          try {
            localStorage.removeItem(persistKey)
          } catch {
            // silent
          }
        }
      }
    }

    tick()  // 즉시 1회 (mount 시점이 늦으면 즉시 올바른 phase로)
    const id = window.setInterval(tick, 100)
    return () => clearInterval(id)
  }, [flowStarted, matchInfo, socket, roomId, persistKey, getServerTime])

  // 점수 throttled broadcast (1s) — matchId 변경 시 dedup 상태 초기화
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
    const a = new Audio(PLAGUE_APOTHECARY_SOUNDS.bgm)
    a.loop = true
    a.volume = 0
    bgmRef.current = a
    return () => {
      a.pause()
      a.src = ''
      bgmRef.current = null
    }
  }, [])

  const isTutorialPhase = introPhase === 'tutorial'
  const isCountingDown = introPhase === 'countdown'
  const isIntroActive = isTutorialPhase || isCountingDown
  const playStarted = flowStarted && introPhase === 'play' && remainingMs > 0
  const isGameOver = flowStarted && introPhase === 'play' && remainingMs <= 0

  // BGM fade in/out + autoplay 실패 시 첫 user gesture에서 재시도.
  // 모든 timer/listener를 cleanup에서 안전하게 제거 (이전엔 once 리스너 leak 가능했음).
  useEffect(() => {
    const a = bgmRef.current
    if (!a) return
    const removers: Array<() => void> = []

    if (playStarted) {
      a.play().catch(() => {
        const retry = () => {
          a.play().catch(() => { /* still blocked */ })
        }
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
  }, [playStarted, isGameOver])

  const onScoreChange = useCallback((newCount: number) => {
    setRemovedCount(newCount)
    pendingScoreRef.current = newCount
    removedCountRef.current = newCount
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
      // 약방 일러스트 (책장+창문+양초) + 가벼운 비네트 → 가운데 빈 공간(책상)에 그리드가 올라감
      background: `
        radial-gradient(ellipse at center, rgba(8,4,4,0.20) 0%, rgba(8,4,4,0.65) 80%, rgba(0,0,0,0.85) 100%),
        url('${PLAGUE_APOTHECARY_ASSETS.bg}') center/cover no-repeat,
        #050202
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
        // 비율 기반(cqw/cqh) — 작은 16:9 박스에서도 LiveRanking과 안 겹치고 HUD 안 가림.
        // top 15cqh: HUD 게이지 + SUMMA 영역 확보. left 19cqw: LiveRanking(180 logical = 18.75cqw) + 여유.
        top: '15cqh', left: '19cqw', right: '1.5cqw', bottom: '1.5cqh',
      }}>
        <VialGrid
          seed={seed}
          currentTarget={currentTarget}
          onScoreChange={onScoreChange}
          paused={!playStarted}
          persistKey={persistKey}
        />
      </div>

      <LiveRanking entries={liveRanking} myNickname={playerName} />

      <MuteToggle bgm={bgmRef.current} />

      {/* intro phase (tutorial 3s → countdown 3s) — 공용 dimmer.
         HEXA/DASH 패턴 일치: 게임 그리드가 살짝 비치는 가벼운 dim (0.45) → "게임 위 overlay" 느낌. */}
      {isIntroActive && (
        <div style={{
          position: 'absolute', inset: 0,
          background: 'rgba(2,1,1,0.45)',
          zIndex: 20,
          pointerEvents: 'none',
        }} />
      )}

      {/* Phase 1: Tutorial only (0~3s) */}
      {isTutorialPhase && (
        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          zIndex: 25,
        }}>
          <Tutorial targetSequence={targetSequence} />
        </div>
      )}

      {/* Phase 2: Countdown 3,2,1 (3~6s) */}
      {isCountingDown && <Countdown label={countdownLabel} />}

      {/* 페이즈 전환 큰 알림 (1.6s) */}
      <PhaseAnnounce phase={announcedPhase} target={currentTarget} />

      <FinalRankingModal
        open={isGameOver}
        myNickname={playerName}
        participants={finalRanking ?? liveRanking}
        myScore={removedCount}
      />
    </div>
  )
}

import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import type { Client } from '@stomp/stompjs'
import { WordMemoryGame } from './WordMemoryGame'
import WaitingForOthers from '../../components/WaitingForOthers'
import MinigameResultRanking from '../../components/MinigameResultRanking'
import {
  useMinigameSync,
  useScheduledFlowStart,
  type MinigameStartCommon,
} from '../../lib/minigameSync'
import ruinBackground from './assets/ruin-background.png'
import './WordMemoryGame.css'

/**
 * WordMemory 통합 셸 어댑터.
 *
 * [흐름]
 *   1. 마운트 → STOMP 구독, 3.5초 후 WORD_MEMORY_JOIN 송신
 *      (BE.start()이 GAME_LOAD 후 3초 뒤 실행되므로 그 전에 JOIN 보내면 sessions 비어 무시됨)
 *   2. WORD_MEMORY_START 수신 → 단어/serverStartAt(인트로 5초 후 미래) 추출
 *   3. serverStartAt까지 IntroOverlay 노출 (게임 설명, ~5초)
 *   4. serverStartAt 도달 → WordMemoryGame 마운트 (MEMORIZE 30초 → INPUT 60초)
 *   5. 90초 입력 완료 → WORD_MEMORY_SUBMIT publish + WaitingForOthersView 노출
 *   6. WORD_MEMORY_END 수신 → 결과 추출 → onEnd로 fe Shell에 알림
 *
 * [안전망]
 *   - publish 큐 — 백그라운드 끊김에도 재연결 후 자동 flush
 *   - BE END 안 오면 105초 후 강제 onEnd (BE schedule 인트로 5 + 게임 90 = 95초 + 10초 여유)
 *
 * [BE 프로토콜]
 *   서버→클라: WORD_MEMORY_START / WORD_MEMORY_LEADERBOARD / WORD_MEMORY_END
 *   클라→서버: WORD_MEMORY_JOIN / WORD_MEMORY_PROGRESS / WORD_MEMORY_SUBMIT
 */

/** BE 종료 스케줄(대기 12 + MEMORIZE 30 + INPUT 60 = 102초)에 여유 */
const SAFETY_TIMEOUT_MS = 110_000

/** scheduledStartAt 도달 후 IntroOverlay 노출 시간 (안내문 읽고 카운트다운). */
const INTRO_DURATION_MS = 5_000

interface AppProps {
  roomId: string
  myNickname: string
  socket: Client
  onEnd: (score: number) => void
}

interface WordMemoryMatchInfo extends MinigameStartCommon {
  memorizeDurationSec: number
  inputDurationSec: number
  words: string[]
}

interface WordMemoryEndPayload {
  rankings: Array<{
    userId: string
    nickname: string
    score: number
    rank: number
    detail: string
  }>
  endedAt: number
}

// 필수 필드 누락 시 null 반환 — BE가 표준 스키마로 보냄을 전제.
function normalizeWordStart(raw: unknown): WordMemoryMatchInfo | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const matchId = typeof r.matchId === 'string' ? r.matchId : null
  const serverNow = typeof r.serverNow === 'number' ? r.serverNow : null
  const scheduledStartAt =
    typeof r.scheduledStartAt === 'number' ? r.scheduledStartAt : null
  const memorizeDurationSec =
    typeof r.memorizeDurationSec === 'number' ? r.memorizeDurationSec : null
  const inputDurationSec =
    typeof r.inputDurationSec === 'number' ? r.inputDurationSec : null
  const words = Array.isArray(r.words) ? (r.words as string[]) : null
  if (
    matchId == null ||
    serverNow == null ||
    scheduledStartAt == null ||
    memorizeDurationSec == null ||
    inputDurationSec == null ||
    words == null
  ) {
    return null
  }
  return {
    matchId,
    serverNow,
    scheduledStartAt,
    memorizeDurationSec,
    inputDurationSec,
    words,
  }
}

export default function App({ roomId, socket, myNickname, onEnd }: AppProps): ReactElement {
  const [introDone, setIntroDone] = useState(false)
  const [endResult, setEndResult] = useState<WordMemoryEndPayload | null>(null)
  const [isLocalEnded, setIsLocalEnded] = useState(false)

  const lastScoreRef = useRef(0)
  const onEndSentRef = useRef(false)
  const pendingPublishRef = useRef<Array<{ destination: string; body: string }>>([])

  // 큐에 쌓인 publish를 socket.connected일 때 일괄 flush
  useEffect(() => {
    if (!socket) return
    const flushInterval = setInterval(() => {
      if (!socket.connected || pendingPublishRef.current.length === 0) return
      const drain = pendingPublishRef.current
      pendingPublishRef.current = []
      drain.forEach((msg) => {
        try {
          socket.publish(msg)
        } catch (err) {
          console.warn('[WordMemoryApp] retry publish failed, re-queue:', err)
          pendingPublishRef.current.push(msg)
        }
      })
    }, 500)
    return () => clearInterval(flushInterval)
  }, [socket])

  const safePublish = useCallback(
    (destination: string, body: string) => {
      if (socket?.connected) {
        try {
          socket.publish({ destination, body })
          return
        } catch (err) {
          console.warn('[WordMemoryApp] publish failed, queueing:', err)
        }
      } else {
        console.warn('[WordMemoryApp] socket disconnected, queueing:', destination)
      }
      pendingPublishRef.current.push({ destination, body })
    },
    [socket],
  )

  // 공용 START 라이프사이클: buffer consume + ROOM/PRIVATE 구독.
  // WORD_MEMORY는 per-user 단어 셔플이 필요한 특수 케이스라 PRIVATE-on-JOIN 패턴을 유지함.
  // BE는 WORD_MEMORY_JOIN 받고 사용자별로 다른 단어 순서로 PRIVATE 응답.
  const matchInfo = useMinigameSync<WordMemoryMatchInfo>({
    startEvent: 'WORD_MEMORY_START',
    socket,
    roomId,
    normalize: normalizeWordStart,
    extraEvents: {
      WORD_MEMORY_END: (p) => setEndResult(p as WordMemoryEndPayload),
    },
  })

  // scheduledStartAt까지 대기 — 도달 후 IntroOverlay 시퀀스 시작.
  const flowStarted = useScheduledFlowStart(matchInfo)

  // 인트로 끝 시각: scheduledStartAt + INTRO_DURATION_MS (모든 클라이언트 동일).
  const introEndAt = matchInfo
    ? matchInfo.scheduledStartAt + INTRO_DURATION_MS
    : null

  // WORD_MEMORY는 PRIVATE-on-JOIN 모델 (per-user 셔플된 단어를 받기 위해).
  // mount 시 한 번 JOIN을 publish해야 BE가 해당 사용자의 단어를 PRIVATE으로 응답.
  useEffect(() => {
    if (!socket || !roomId) return
    safePublish(
      `/app/room/${roomId}`,
      JSON.stringify({ eventType: 'WORD_MEMORY_JOIN', payload: null }),
    )
  }, [socket, roomId, safePublish])

  // 새 매치 도착 시 per-round 상태 리셋
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!matchInfo) return
    setIntroDone(false)
    setEndResult(null)
    setIsLocalEnded(false)
    onEndSentRef.current = false
  }, [matchInfo?.matchId])

  const handleProgress = useCallback(
    (progress: { score: number }) => {
      lastScoreRef.current = progress.score
      safePublish(`/app/room/${roomId}`, JSON.stringify({
        eventType: 'WORD_MEMORY_PROGRESS',
        payload: { score: progress.score },
      }))
    },
    [safePublish, roomId],
  )

  // 90초 입력 완료 → SUBMIT 송신 + 다른 플레이어 기다리기
  const handleComplete = useCallback(
    (result: { score: number; detail: string; correctWords: string[] }) => {
      if (isLocalEnded) return
      setIsLocalEnded(true)
      lastScoreRef.current = result.score
      safePublish(`/app/room/${roomId}`, JSON.stringify({
        eventType: 'WORD_MEMORY_SUBMIT',
        payload: { correctWords: result.correctWords },
      }))
    },
    [isLocalEnded, safePublish, roomId],
  )

  // 인트로 타이머: scheduledStartAt + INTRO_DURATION 도달 시 introDone=true.
  // flowStarted=false면 아직 대기 중이라 setup 안 함.
  useEffect(() => {
    if (!flowStarted || introEndAt === null || introDone) return
    const remaining = introEndAt - Date.now()
    if (remaining <= 0) {
      setIntroDone(true)
      return
    }
    const t = setTimeout(() => setIntroDone(true), remaining)
    return () => clearTimeout(t)
  }, [flowStarted, introEndAt, introDone])

  // BE END 수신 → MinigameResultRanking 7초 노출 후 onEnd (다른 게임과 동일한 패턴).
  // onEnd 자체는 overlay onComplete에서 호출하므로 여기선 트리거만.
  const handleResultOverlayComplete = useCallback(() => {
    if (onEndSentRef.current || !endResult) return
    onEndSentRef.current = true
    const myRow = endResult.rankings.find((r) => r.nickname === myNickname)
    onEnd(myRow?.score ?? lastScoreRef.current)
  }, [endResult, myNickname, onEnd])

  // 안전망: BE END가 110초 내에 안 오면 강제로 onEnd.
  // endResult가 도착하면 overlay가 종료를 처리하므로 안전망은 정지.
  useEffect(() => {
    if (!matchInfo || endResult) return
    const timeout = setTimeout(() => {
      if (onEndSentRef.current) return
      console.warn('[WordMemoryApp] BE END not received within safety window, forcing onEnd')
      onEndSentRef.current = true
      onEnd(lastScoreRef.current)
    }, SAFETY_TIMEOUT_MS)
    return () => clearTimeout(timeout)
  }, [matchInfo, endResult, onEnd])

  return (
    <div style={containerStyle}>
      {!matchInfo ? (
        <WaitingView />
      ) : !flowStarted ? (
        <WaitingForOthers />
      ) : !introDone && introEndAt !== null ? (
        <IntroOverlay
          title="단어 외우기"
          lines={[
            '비석에 새겨진 30개의 단어를',
            '30초 동안 외우세요.',
            '비석이 무너진 후 60초 동안',
            '기억나는 단어를 양피지에 적으면 됩니다.',
          ]}
          serverStartAt={introEndAt}
        />
      ) : endResult ? (
        <MinigameResultRanking
          participants={endResult.rankings.map((r) => ({
            // BE WordMemory userId는 string이므로 number로 변환.
            // parseInt 실패 시 NaN이 되지만 키는 nickname 기반이라 영향 없음.
            userId: Number.parseInt(r.userId, 10),
            nickname: r.nickname,
            score: r.score,
            rank: r.rank,
          }))}
          myNickname={myNickname}
          onComplete={handleResultOverlayComplete}
        />
      ) : isLocalEnded ? (
        <WaitingForOthersView score={lastScoreRef.current} />
      ) : (
        <WordMemoryGame
          key={matchInfo.scheduledStartAt}
          config={{
            // serverStartAt = MEMORIZE phase 시작 절대시각 = 인트로 끝 = scheduledStartAt + INTRO_DURATION_MS.
            // 늦게 mount돼도 useServerSyncedTimer가 wall-clock 기준으로 elapsed 계산해서
            // 모든 클라이언트가 동일 시점에 phase 전환됨.
            serverStartAt: introEndAt ?? matchInfo.scheduledStartAt,
            payload: { words: matchInfo.words },
          }}
          onReady={() => { /* no-op */ }}
          onProgress={handleProgress}
          onComplete={handleComplete}
        />
      )}
    </div>
  )
}

// ============================================================
//  Layout — GamePage shell이 이미 16:9 박스를 제공하므로 100%×100% 채움.
//  containerType:size로 자식이 cqw/cqh 단위 사용 가능.
// ============================================================

const containerStyle: React.CSSProperties = {
  position: 'relative',
  width: '100%',
  height: '100%',
  background: '#0a0a0a',
  overflow: 'hidden',
  containerType: 'size',
}

function WaitingView(): ReactElement {
  return (
    <div style={overlayStyle}>
      <div style={{ fontSize: 18, opacity: 0.85 }}>게임 시작 신호 대기 중…</div>
    </div>
  )
}

function IntroOverlay({
  title,
  lines,
  serverStartAt,
}: {
  title: string
  lines: string[]
  serverStartAt: number
}): ReactElement {
  const [remainingSec, setRemainingSec] = useState(() =>
    Math.max(0, Math.ceil((serverStartAt - Date.now()) / 1000)),
  )
  useEffect(() => {
    const interval = setInterval(() => {
      const r = Math.max(0, Math.ceil((serverStartAt - Date.now()) / 1000))
      setRemainingSec(r)
    }, 100)
    return () => clearInterval(interval)
  }, [serverStartAt])

  return (
    <div className="wm-intro-stage">
      <div className="wm-intro-bg" style={{ backgroundImage: `url(${ruinBackground})` }} />
      <div className="wm-intro-panel">
        <div className="wm-intro-eyebrow">고대 비석의 시험</div>
        <h1 className="wm-intro-title">{title}</h1>
        <div className="wm-intro-divider">
          <span className="wm-intro-divider-mark">✦ ✦ ✦</span>
        </div>
        <ul className="wm-intro-lines">
          {lines.map((line, i) => <li key={i}>{line}</li>)}
        </ul>
        <div className="wm-intro-footer">
          <span className="wm-intro-count-num">{remainingSec}</span>
          <span className="wm-intro-count-unit">초 후 시작</span>
        </div>
      </div>
    </div>
  )
}

function WaitingForOthersView({ score }: { score: number }): ReactElement {
  return (
    <div style={overlayStyle}>
      <div style={{ fontSize: 22, marginBottom: 12, fontWeight: 600 }}>
        다른 플레이어를 기다리는 중…
      </div>
      <div style={{ fontSize: 14, opacity: 0.7 }}>내 점수: {score}점</div>
    </div>
  )
}

const overlayStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#ffffff',
  fontFamily: 'Pretendard, sans-serif',
  background: '#0a0a0a',
  padding: '4cqw',
  boxSizing: 'border-box',
}

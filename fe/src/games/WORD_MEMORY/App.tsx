import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import type { Client } from '@stomp/stompjs'
import { WordMemoryGame } from './WordMemoryGame'
import './WordMemoryGame.css'

/**
 * WordMemory 통합 셸 어댑터.
 *
 * [흐름]
 *   1. 마운트 → STOMP 구독, 3.5초 후 WORD_MEMORY_JOIN 송신
 *      (BE.start()이 GAME_LOAD 후 3초 뒤 실행되므로 그 전에 JOIN 보내면 sessions 비어 무시됨)
 *   2. WORD_MEMORY_START 수신 → 단어/serverStartAt 추출 → WordMemoryGame 마운트
 *   3. 90초 입력 완료 → WORD_MEMORY_SUBMIT publish + WaitingForOthersView 노출
 *   4. WORD_MEMORY_END 수신 → 결과 추출 → onEnd로 fe Shell에 알림
 *
 * [안전망]
 *   - publish 큐 — 백그라운드 끊김에도 재연결 후 자동 flush
 *   - BE END 안 오면 100초 후 강제 onEnd (BE schedule ~93초 + 7초 여유)
 *
 * [BE 프로토콜]
 *   서버→클라: WORD_MEMORY_START / WORD_MEMORY_LEADERBOARD / WORD_MEMORY_END
 *   클라→서버: WORD_MEMORY_JOIN / WORD_MEMORY_PROGRESS / WORD_MEMORY_SUBMIT
 */

const PRIVATE_QUEUE = '/user/queue/private'
const ROOM_TOPIC = (roomId: string) => `/topic/room/${roomId}`

/** BE GameService.DELAY_SECONDS = 3 + 약간의 여유 */
const JOIN_DELAY_MS = 3500

/** BE 종료 스케줄(GAME_LOAD+3+90초)에 충분한 여유 */
const SAFETY_TIMEOUT_MS = 100_000

interface AppProps {
  roomId: string
  myNickname: string
  socket: Client
  onEnd: (score: number) => void
}

interface WordMemoryStartPayload {
  serverStartAt: number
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

export default function App({ roomId, socket, myNickname, onEnd }: AppProps): ReactElement {
  const [startPayload, setStartPayload] = useState<WordMemoryStartPayload | null>(null)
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

  useEffect(() => {
    if (!socket || !roomId) return

    const dispatch = (message: { body: string }) => {
      try {
        const env = JSON.parse(message.body) as { eventType?: string; payload?: unknown }
        switch (env.eventType) {
          case 'WORD_MEMORY_START':
            setStartPayload(env.payload as WordMemoryStartPayload)
            setEndResult(null)
            setIsLocalEnded(false)
            onEndSentRef.current = false
            return
          case 'WORD_MEMORY_END':
            setEndResult(env.payload as WordMemoryEndPayload)
            return
          default:
            return
        }
      } catch {
        // ignore malformed frames
      }
    }

    const subPrivate = socket.subscribe(PRIVATE_QUEUE, dispatch)
    const subRoom = socket.subscribe(ROOM_TOPIC(roomId), dispatch)

    const joinTimer = setTimeout(() => {
      safePublish(`/app/room/${roomId}`, JSON.stringify({
        eventType: 'WORD_MEMORY_JOIN',
        payload: null,
      }))
    }, JOIN_DELAY_MS)

    return () => {
      clearTimeout(joinTimer)
      try { subPrivate.unsubscribe() } catch { /* ignore */ }
      try { subRoom.unsubscribe() } catch { /* ignore */ }
    }
  }, [socket, roomId, safePublish])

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

  // BE END 수신 → fe Shell에 onEnd 알림
  useEffect(() => {
    if (!endResult || onEndSentRef.current) return
    onEndSentRef.current = true
    const myRow = endResult.rankings.find((r) => r.nickname === myNickname)
    onEnd(myRow?.score ?? lastScoreRef.current)
  }, [endResult, myNickname, onEnd])

  // 안전망: BE END가 100초 내에 안 오면 강제로 onEnd
  useEffect(() => {
    if (!startPayload) return
    const timeout = setTimeout(() => {
      if (onEndSentRef.current) return
      console.warn('[WordMemoryApp] BE END not received within safety window, forcing onEnd')
      onEndSentRef.current = true
      onEnd(lastScoreRef.current)
    }, SAFETY_TIMEOUT_MS)
    return () => clearTimeout(timeout)
  }, [startPayload, onEnd])

  return (
    <div style={shellStyle}>
      <div style={letterboxStyle}>
        {!startPayload ? (
          <WaitingView />
        ) : isLocalEnded ? (
          <WaitingForOthersView score={lastScoreRef.current} />
        ) : (
          <WordMemoryGame
            key={startPayload.serverStartAt}
            config={{
              serverStartAt: startPayload.serverStartAt,
              payload: { words: startPayload.words },
            }}
            onReady={() => { /* no-op */ }}
            onProgress={handleProgress}
            onComplete={handleComplete}
          />
        )}
      </div>
    </div>
  )
}

// ============================================================
//  Layout — 셸 16:9 letterbox (dash-dash / in-the-hexagon과 동일 패턴)
// ============================================================

const shellStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  background: '#0a0a0a',
  overflow: 'hidden',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
}

const letterboxStyle: React.CSSProperties = {
  position: 'relative',
  aspectRatio: '16 / 9',
  width: 'min(100%, calc(100% * 16 / 9))',
  height: 'min(100%, calc(100% * 9 / 16))',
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
}

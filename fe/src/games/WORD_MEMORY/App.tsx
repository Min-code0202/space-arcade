import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import type { Client } from '@stomp/stompjs'
import { WordMemoryGame } from './WordMemoryGame'
import './WordMemoryGame.css'

/**
 * WordMemory 통합 셸 어댑터.
 *
 * [패턴 — DASH_DASH / IN_THE_HEXAGON과 통일]
 *   - 마운트 시 STOMP 구독, 3.5초 후 WORD_MEMORY_JOIN 송신
 *     (BE.start()이 GAME_LOAD 후 3초 뒤 실행되므로 그 전에 JOIN하면 sessions 비어 무시됨)
 *   - WORD_MEMORY_START 수신 → words/serverStartAt 추출 → WordMemoryGame 마운트
 *   - 게임 90초 완료(FE 로컬) 시 SUBMIT publish + 즉시 onEnd 호출
 *     → fe Shell이 'loading'으로 전환되고, BE의 GAME_INTERMEDIATE_RANK / GAME_LOAD로 다음 게임 진행
 *   - BE의 WORD_MEMORY_END broadcast를 기다리지 않음
 *
 * [BE 프로토콜]
 *   서버→클라: WORD_MEMORY_START / WORD_MEMORY_LEADERBOARD
 *   클라→서버: WORD_MEMORY_JOIN / WORD_MEMORY_PROGRESS / WORD_MEMORY_SUBMIT
 */

const PRIVATE_QUEUE = '/user/queue/private'
const ROOM_TOPIC = (roomId: string) => `/topic/room/${roomId}`

/** BE GameService.DELAY_SECONDS = 3 + 약간의 여유 */
const JOIN_DELAY_MS = 3500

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

export default function App({ roomId, socket, onEnd }: AppProps): ReactElement {
  const [startPayload, setStartPayload] = useState<WordMemoryStartPayload | null>(null)

  const lastScoreRef = useRef(0)
  const endSentRef = useRef(false)
  const pendingPublishRef = useRef<Array<{ destination: string; body: string }>>([])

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
        if (env.eventType === 'WORD_MEMORY_START') {
          setStartPayload(env.payload as WordMemoryStartPayload)
          endSentRef.current = false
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

  const handleComplete = useCallback(
    (result: { score: number; detail: string; correctWords: string[] }) => {
      if (endSentRef.current) return
      endSentRef.current = true

      lastScoreRef.current = result.score

      safePublish(`/app/room/${roomId}`, JSON.stringify({
        eventType: 'WORD_MEMORY_SUBMIT',
        payload: { correctWords: result.correctWords },
      }))

      // 즉시 fe Shell에 알림 → 'loading' 전환 → BE 후속 이벤트로 다음 게임 진행
      onEnd(result.score)
    },
    [safePublish, roomId, onEnd],
  )

  if (!startPayload) {
    return <WaitingView />
  }

  return (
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
  )
}

function WaitingView(): ReactElement {
  return (
    <div style={overlayStyle}>
      <div style={{ fontSize: 18, opacity: 0.85 }}>게임 시작 신호 대기 중…</div>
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

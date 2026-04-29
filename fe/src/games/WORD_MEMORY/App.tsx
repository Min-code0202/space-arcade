import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import type { Client } from '@stomp/stompjs'
import { WordMemoryGame } from './WordMemoryGame'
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

const PRIVATE_QUEUE = '/user/queue/private'
const ROOM_TOPIC = (roomId: string) => `/topic/room/${roomId}`

/**
 * JOIN을 mount 즉시 보낸다.
 * 원래 3.5s 지연 — BE GameService.DELAY_SECONDS(3s) 전에 JOIN 보내면 sessions 비어 무시되기 때문이었다.
 * 현재 FE 흐름: GAME_LOAD → 룰렛(SlotReveal ~6.4s) → 포탈(PortalTransition ~3.0s) → App mount.
 * mount 시점에 이미 GAME_LOAD로부터 9.4초가 지났으므로 BE.start()는 7초 전에 끝나 있음 → 즉시 JOIN해도 안전.
 */
const JOIN_DELAY_MS = 0

/** BE 종료 스케줄(대기 12 + MEMORIZE 30 + INPUT 60 = 102초)에 여유 */
const SAFETY_TIMEOUT_MS = 110_000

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

  useEffect(() => {
    if (!socket || !roomId) return

    const dispatch = (message: { body: string }) => {
      try {
        const env = JSON.parse(message.body) as { eventType?: string; payload?: unknown }
        switch (env.eventType) {
          case 'WORD_MEMORY_START': {
            const p = env.payload as WordMemoryStartPayload
            setStartPayload(p)
            // 늦게 마운트해서 이미 인트로 시간이 지났으면 즉시 게임 진입.
            setIntroDone(Date.now() >= p.serverStartAt)
            setEndResult(null)
            setIsLocalEnded(false)
            onEndSentRef.current = false
            return
          }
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

  // 인트로 타이머: serverStartAt 도달 시 introDone=true
  useEffect(() => {
    if (!startPayload || introDone) return
    const remaining = startPayload.serverStartAt - Date.now()
    if (remaining <= 0) {
      setIntroDone(true)
      return
    }
    const t = setTimeout(() => setIntroDone(true), remaining)
    return () => clearTimeout(t)
  }, [startPayload, introDone])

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
    <div style={containerStyle}>
      {!startPayload ? (
        <WaitingView />
      ) : !introDone ? (
        <IntroOverlay
          title="단어 외우기"
          lines={[
            '비석에 새겨진 30개의 단어를',
            '30초 동안 외우세요.',
            '비석이 무너진 후 60초 동안',
            '기억나는 단어를 양피지에 적으면 됩니다.',
          ]}
          serverStartAt={startPayload.serverStartAt}
        />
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

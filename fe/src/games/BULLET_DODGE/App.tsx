import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import type { Client } from '@stomp/stompjs'
import { BulletDodge } from './BulletDodge'
import type { BulletDodgeResult } from './core/types'
import './BulletDodgeApp.css'

/**
 * BulletDodge 통합 셸 어댑터.
 *
 * [흐름]
 *   1. 마운트 → STOMP 구독 (room/private) + READY 송신
 *   2. BULLET_DODGE_START 수신 → seed/serverStartAt 추출
 *   3. serverStartAt까지 IntroOverlay 노출 (게임 설명, ~5초)
 *   4. serverStartAt 도달 → BulletDodge 마운트 (자체 카운트다운 3-2-1 후 60초 플레이)
 *   5. 로컬 게임 종료(사망/클리어) → DEATH/CLEAR publish + WaitingForOthersView 노출
 *   6. BULLET_DODGE_END 수신 → 결과 추출 → onEnd로 fe Shell에 알림
 *
 * [안전망]
 *   - publish 큐: 백그라운드 끊김에도 재연결 시 자동 flush
 *   - BE END 안 오면 75초 후 강제 onEnd (BE schedule 68초 + 7초 여유)
 *
 * [BE 프로토콜]
 *   서버→클라: BULLET_DODGE_START / BULLET_DODGE_UPDATE / BULLET_DODGE_END
 *   클라→서버: BULLET_DODGE_READY / BULLET_DODGE_DEATH / BULLET_DODGE_CLEAR
 */

const PRIVATE_QUEUE = '/user/queue/private'
const ROOM_TOPIC = (roomId: string) => `/topic/room/${roomId}`

/** BE 종료 스케줄(인트로 5 + 카운트다운 3 + 게임 60 = 68초)에 7초 여유 */
const SAFETY_TIMEOUT_MS = 75_000

interface AppProps {
  roomId: string
  myNickname: string
  socket: Client
  onEnd: (score: number) => void
}

export default function App({ roomId, socket, myNickname, onEnd }: AppProps): ReactElement {
  const [seed, setSeed] = useState<number | null>(null)
  const [serverStartAt, setServerStartAt] = useState<number | null>(null)
  const [introDone, setIntroDone] = useState(false)
  const [endResult, setEndResult] = useState<BulletDodgeEndPayload | null>(null)
  const [lastEvent, setLastEvent] = useState<BulletDodgeUpdatePayload | null>(null)
  const [isLocalEnded, setIsLocalEnded] = useState(false)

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
          console.warn('[BulletDodgeApp] retry publish failed, re-queue:', err)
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
          console.warn('[BulletDodgeApp] publish failed, queueing:', err)
        }
      } else {
        console.warn('[BulletDodgeApp] socket disconnected, queueing:', destination)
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
          case 'BULLET_DODGE_START': {
            const p = env.payload as BulletDodgeStartPayload
            setSeed(p.seed)
            setServerStartAt(p.serverStartAt)
            // 늦게 마운트해서 이미 인트로 시간이 지났으면 즉시 게임 진입.
            setIntroDone(Date.now() >= p.serverStartAt)
            setEndResult(null)
            setLastEvent(null)
            setIsLocalEnded(false)
            onEndSentRef.current = false
            return
          }
          case 'BULLET_DODGE_UPDATE':
            setLastEvent(env.payload as BulletDodgeUpdatePayload)
            return
          case 'BULLET_DODGE_END':
            setEndResult(env.payload as BulletDodgeEndPayload)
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

    // BULLET_DODGE_READY 송신 → 2번째+ 게임에서 BROADCAST 놓쳤을 때 PRIVATE으로 재발행 받기
    safePublish(`/app/room/${roomId}`, JSON.stringify({
      eventType: 'BULLET_DODGE_READY',
      payload: {},
    }))

    return () => {
      try { subPrivate.unsubscribe() } catch { /* ignore */ }
      try { subRoom.unsubscribe() } catch { /* ignore */ }
    }
  }, [socket, roomId, safePublish])

  // 인트로 타이머: serverStartAt 도달 시 introDone=true
  useEffect(() => {
    if (serverStartAt === null || introDone) return
    const remaining = serverStartAt - Date.now()
    if (remaining <= 0) {
      setIntroDone(true)
      return
    }
    const t = setTimeout(() => setIntroDone(true), remaining)
    return () => clearTimeout(t)
  }, [serverStartAt, introDone])

  // 로컬 게임 종료(사망/클리어) — DEATH/CLEAR 송신 + WaitingForOthersView 노출
  const handleResult = useCallback(
    (result: BulletDodgeResult) => {
      if (isLocalEnded) return
      setIsLocalEnded(true)

      const destination = `/app/room/${roomId}`
      const body = result.cleared
        ? JSON.stringify({ eventType: 'BULLET_DODGE_CLEAR', payload: {} })
        : JSON.stringify({
            eventType: 'BULLET_DODGE_DEATH',
            payload: { survivalTimeSec: result.survivalTimeSec },
          })
      safePublish(destination, body)
    },
    [isLocalEnded, safePublish, roomId],
  )

  // BE END 수신 → fe Shell에 onEnd 알림
  useEffect(() => {
    if (!endResult || onEndSentRef.current) return
    onEndSentRef.current = true
    const myRow = endResult.rankings.find((r) => r.nickname === myNickname)
    onEnd(myRow?.score ?? 0)
  }, [endResult, myNickname, onEnd])

  // 안전망: BE END가 75초 내에 안 오면 강제로 onEnd
  useEffect(() => {
    if (seed === null) return
    const timeout = setTimeout(() => {
      if (onEndSentRef.current) return
      console.warn('[BulletDodgeApp] BE END not received within safety window, forcing onEnd')
      onEndSentRef.current = true
      onEnd(0)
    }, SAFETY_TIMEOUT_MS)
    return () => clearTimeout(timeout)
  }, [seed, onEnd])

  return (
    <div style={containerStyle}>
      {seed === null || serverStartAt === null ? (
        <WaitingView />
      ) : !introDone ? (
        <IntroOverlay
          title="탄막 피하기"
          lines={[
            '사방에서 날아오는 총알을 피해',
            '60초간 살아남으면 클리어!',
            '10초마다 탄막이 거세집니다.',
            '⬅ ➡ ⬆ ⬇ 화살표로 이동',
          ]}
          serverStartAt={serverStartAt}
        />
      ) : isLocalEnded ? (
        <WaitingForOthersView lastEvent={lastEvent} />
      ) : (
        <>
          <BulletDodge key={seed} seed={seed} onResult={handleResult} />
          {lastEvent && <FinishedToast event={lastEvent} />}
        </>
      )}
    </div>
  )
}

// ============================================================
//  Layout
// ============================================================

const containerStyle: React.CSSProperties = {
  position: 'relative',
  width: '100%',
  height: '100%',
  background: '#0c0905',
  overflow: 'hidden',
  containerType: 'size',
}

// ============================================================
//  서브 뷰
// ============================================================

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
    <div className="bd-intro-stage">
      <div className="bd-intro-bg" />
      <div className="bd-intro-panel">
        <div className="bd-intro-eyebrow">⚠ MISSION BRIEFING</div>
        <h1 className="bd-intro-title">{title}</h1>
        <div className="bd-intro-divider" />
        <ul className="bd-intro-lines">
          {lines.map((line, i) => <li key={i}>{line}</li>)}
        </ul>
        <div className="bd-intro-footer">
          <span className="bd-intro-count-num">{remainingSec}</span>
          <span className="bd-intro-count-unit">초 후 작전 개시</span>
        </div>
      </div>
    </div>
  )
}

function WaitingForOthersView({ lastEvent }: { lastEvent: BulletDodgeUpdatePayload | null }): ReactElement {
  const finishedText = lastEvent
    ? `${lastEvent.finishedCount} / ${lastEvent.totalCount}명 종료`
    : null
  return (
    <div style={overlayStyle}>
      <div style={{ fontSize: 22, marginBottom: 12, fontWeight: 600 }}>
        다른 플레이어를 기다리는 중…
      </div>
      {finishedText && (
        <div style={{ fontSize: 14, opacity: 0.7 }}>{finishedText}</div>
      )}
    </div>
  )
}

function FinishedToast({ event }: { event: BulletDodgeUpdatePayload }): ReactElement {
  const text = event.cleared
    ? `${event.nickname} 클리어!`
    : `${event.nickname} 탈락 (${event.survivalTimeSec.toFixed(1)}s)`
  return (
    <div
      style={{
        position: 'absolute',
        top: 60,
        left: '50%',
        transform: 'translateX(-50%)',
        background: 'rgba(0, 0, 0, 0.6)',
        padding: '6px 16px',
        borderRadius: 6,
        fontSize: 14,
        color: event.cleared ? '#00ffcc' : '#ff6b6b',
        zIndex: 30,
      }}
    >
      {text}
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

// ============================================================
//  Payload 타입 (BE PROTOCOL.md와 1:1 매칭)
// ============================================================

interface BulletDodgeStartPayload {
  seed: number
  serverStartAt: number
  gameDurationSec: number
  phaseDurationSec: number
}

interface BulletDodgeUpdatePayload {
  finishedCount: number
  totalCount: number
  userId: number
  nickname: string
  survivalTimeSec: number
  cleared: boolean
}

interface BulletDodgeEndPayload {
  rankings: Array<{
    userId: number
    nickname: string
    survivalTimeSec: number
    rank: number
    score: number
    cleared: boolean
  }>
  endedAt: number
}

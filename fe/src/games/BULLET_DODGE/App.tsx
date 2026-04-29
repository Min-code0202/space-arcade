import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import type { Client } from '@stomp/stompjs'
import { BulletDodge } from './BulletDodge'
import type { BulletDodgeResult } from './core/types'

/**
 * BulletDodge 통합 셸 어댑터.
 *
 * [패턴 — DASH_DASH / IN_THE_HEXAGON과 통일]
 *   - 마운트 시 게임별 STOMP 토픽 구독
 *   - 게임 종료(FE 로컬 감지) 시 즉시 publish + onEnd 호출
 *     → fe Shell이 'loading'으로 전환되고, BE의 GAME_INTERMEDIATE_RANK / GAME_LOAD를 자연스럽게 받아
 *       다음 게임으로 진행
 *   - BE의 BULLET_DODGE_END broadcast를 기다리지 않음 (네트워크 끊김 등으로 안 올 수 있어 위험)
 *
 * [BE 프로토콜]
 *   서버→클라: BULLET_DODGE_START / BULLET_DODGE_UPDATE
 *   클라→서버: BULLET_DODGE_DEATH / BULLET_DODGE_CLEAR
 */

const PRIVATE_QUEUE = '/user/queue/private'
const ROOM_TOPIC = (roomId: string) => `/topic/room/${roomId}`

interface AppProps {
  roomId: string
  myNickname: string
  socket: Client
  onEnd: (score: number) => void
}

export default function App({ roomId, socket, onEnd }: AppProps): ReactElement {
  const [seed, setSeed] = useState<number | null>(null)
  const [lastEvent, setLastEvent] = useState<BulletDodgeUpdatePayload | null>(null)

  // 게임 종료 onEnd 중복 호출 방지 (FE 로컬 감지와 BE 이벤트 중 먼저 오는 쪽 한 번만)
  const endSentRef = useRef(false)

  // 백그라운드 탭 등으로 소켓이 일시 끊긴 경우 publish가 throw됨.
  // 끊긴 동안 보내지 못한 메시지를 큐에 쌓아두고 재연결 후 자동 flush.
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

  // 서버 메시지 구독 (BULLET_DODGE_START → seed, UPDATE → 다른 사용자 종료 토스트)
  useEffect(() => {
    if (!socket || !roomId) return

    const dispatch = (message: { body: string }) => {
      try {
        const env = JSON.parse(message.body) as { eventType?: string; payload?: unknown }
        switch (env.eventType) {
          case 'BULLET_DODGE_START': {
            const p = env.payload as BulletDodgeStartPayload
            setSeed(p.seed)
            setLastEvent(null)
            endSentRef.current = false
            return
          }
          case 'BULLET_DODGE_UPDATE':
            setLastEvent(env.payload as BulletDodgeUpdatePayload)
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

    return () => {
      try { subPrivate.unsubscribe() } catch { /* ignore */ }
      try { subRoom.unsubscribe() } catch { /* ignore */ }
    }
  }, [socket, roomId])

  const handleResult = useCallback(
    (result: BulletDodgeResult) => {
      if (endSentRef.current) return
      endSentRef.current = true

      const destination = `/app/room/${roomId}`
      const body = result.cleared
        ? JSON.stringify({ eventType: 'BULLET_DODGE_CLEAR', payload: {} })
        : JSON.stringify({
            eventType: 'BULLET_DODGE_DEATH',
            payload: { survivalTimeSec: result.survivalTimeSec },
          })
      safePublish(destination, body)

      // 즉시 fe Shell에 알림 → 'loading' 전환 → BE 후속 이벤트로 다음 게임 진행
      onEnd(result.score)
    },
    [safePublish, roomId, onEnd],
  )

  if (seed === null) {
    return <WaitingView />
  }

  return (
    <>
      <BulletDodge key={seed} seed={seed} onResult={handleResult} />
      {lastEvent && <FinishedToast event={lastEvent} />}
    </>
  )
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

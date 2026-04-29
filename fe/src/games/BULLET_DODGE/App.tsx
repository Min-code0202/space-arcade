import { useCallback, useEffect, useState, type ReactElement } from 'react'
import type { Client } from '@stomp/stompjs'
import { BulletDodge } from './BulletDodge'
import type { BulletDodgeResult } from './core/types'

/**
 * BulletDodge 통합 셸 어댑터.
 *
 * [책임]
 *   - STOMP 구독: /topic/room/{roomId}, /user/queue/private
 *   - BULLET_DODGE_START 수신 → seed 추출 → BulletDodge 마운트
 *   - BulletDodge.onResult → DEATH/CLEAR envelope 송신
 *   - BULLET_DODGE_END 수신 → 결과 화면 + 셸에 onEnd 알림
 *
 * [BE 프로토콜]
 *   서버→클라: BULLET_DODGE_START / BULLET_DODGE_UPDATE / BULLET_DODGE_END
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

export default function App({ roomId, myNickname, socket, onEnd }: AppProps): ReactElement {
  const [seed, setSeed] = useState<number | null>(null)
  const [endResult, setEndResult] = useState<BulletDodgeEndPayload | null>(null)
  const [lastEvent, setLastEvent] = useState<BulletDodgeUpdatePayload | null>(null)

  useEffect(() => {
    if (!socket || !roomId) return

    const dispatch = (message: { body: string }) => {
      try {
        const env = JSON.parse(message.body) as { eventType?: string; payload?: unknown }
        switch (env.eventType) {
          case 'BULLET_DODGE_START': {
            const p = env.payload as BulletDodgeStartPayload
            setSeed(p.seed)
            setEndResult(null)
            setLastEvent(null)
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

    const subRoom = socket.subscribe(ROOM_TOPIC(roomId), dispatch)
    const subPrivate = socket.subscribe(PRIVATE_QUEUE, dispatch)

    return () => {
      try { subRoom.unsubscribe() } catch { /* ignore */ }
      try { subPrivate.unsubscribe() } catch { /* ignore */ }
    }
  }, [socket, roomId])

  const handleResult = useCallback(
    (result: BulletDodgeResult) => {
      if (!socket || !roomId) return
      if (result.cleared) {
        socket.publish({
          destination: `/app/room/${roomId}`,
          body: JSON.stringify({ eventType: 'BULLET_DODGE_CLEAR', payload: {} }),
        })
      } else {
        socket.publish({
          destination: `/app/room/${roomId}`,
          body: JSON.stringify({
            eventType: 'BULLET_DODGE_DEATH',
            payload: { survivalTimeSec: result.survivalTimeSec },
          }),
        })
      }
    },
    [socket, roomId],
  )

  // 라운드 종료 신호 수신 → 결과 보여주고 셸에 onEnd 알림
  useEffect(() => {
    if (!endResult) return
    const myRow = endResult.rankings.find((r) => r.nickname === myNickname)
    onEnd(myRow?.score ?? 0)
  }, [endResult, myNickname, onEnd])

  if (endResult) {
    return <RoundResultView result={endResult} />
  }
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

function RoundResultView({ result }: { result: BulletDodgeEndPayload }): ReactElement {
  return (
    <div style={overlayStyle}>
      <div style={{ fontSize: 24, marginBottom: 16, fontWeight: 'bold' }}>라운드 종료</div>
      <ol style={{ margin: 0, padding: 0, listStyle: 'none', textAlign: 'left' }}>
        {result.rankings.map((r) => (
          <li key={r.userId} style={{ padding: '4px 0', fontSize: 16 }}>
            {r.rank}위 — {r.nickname}: {r.score}점{' '}
            <span style={{ opacity: 0.7, fontSize: 13 }}>
              ({r.survivalTimeSec.toFixed(1)}s{r.cleared ? ' 클리어' : ''})
            </span>
          </li>
        ))}
      </ol>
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

import { useCallback, useEffect, useState, type ReactElement } from 'react'
import { useParams } from 'react-router-dom'
import type { GameModuleProps } from '../../types/game'
import { BulletDodge } from './BulletDodge'
import type { BulletDodgeResult } from './core/types'

/**
 * fe 통합 셸이 GAME_REGISTRY를 통해 마운트하는 진입점.
 *
 * - 마스터 GameModuleProps의 socket(StompClient)을 그대로 재사용
 * - roomId는 react-router의 useParams로 추출 (`/rooms/:roomId/game`)
 * - BULLET_DODGE_* 이벤트는 게임 전용이라 여기서 직접 구독/발신
 *
 * [BE 프로토콜]
 *   서버→클라: BULLET_DODGE_START / BULLET_DODGE_UPDATE / BULLET_DODGE_END
 *   클라→서버: BULLET_DODGE_DEATH / BULLET_DODGE_CLEAR
 */
export default function BulletDodgeShellAdapter(props: GameModuleProps): ReactElement {
  const { socket, onEnd } = props
  const { roomId } = useParams<{ roomId: string }>()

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

    const subRoom = socket.subscribe(`/topic/room/${roomId}`, dispatch)
    const subPrivate = socket.subscribe('/user/queue/private', dispatch)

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
    const myNickname = props.myNickname
    const myRow = endResult.rankings.find((r) => r.nickname === myNickname)
    onEnd(myRow?.score ?? 0)
  }, [endResult, props.myNickname, onEnd])

  if (endResult) {
    return <RoundResultView result={endResult} />
  }
  if (seed === null) {
    return <WaitingView />
  }

  return (
    <div style={{ width: '100%', height: '100%' }}>
      <BulletDodge key={seed} seed={seed} onResult={handleResult} />
      {lastEvent && <FinishedToast event={lastEvent} />}
    </div>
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

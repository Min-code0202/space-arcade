import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import type { Client } from '@stomp/stompjs'
import { BulletDodge } from './BulletDodge'
import { useMinigameSync, type MinigameStartCommon } from '../../lib/minigameSync'
import type { BulletDodgeResult } from './core/types'
import './BulletDodgeApp.css'

/**
 * BulletDodge 통합 셸 어댑터.
 *
 * [흐름]
 *   1. 마운트 → useMinigameSync (buffer consume + ROOM/PRIVATE 구독 + READY publish)
 *   2. BULLET_DODGE_START 수신/consume → seed/serverStartAt 추출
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

/** BE 종료 스케줄(대기 12 + 카운트다운 3 + 게임 60 = 75초)에 여유 */
const SAFETY_TIMEOUT_MS = 85_000

interface AppProps {
  roomId: string
  myNickname: string
  socket: Client
  onEnd: (score: number) => void
}

interface BulletDodgeMatchInfo extends MinigameStartCommon {
  seed: number
  gameDurationSec: number
  phaseDurationSec: number
}

// BE는 현재 matchId/serverNow 없이 seed + serverStartAt만 보냄.
// 누락 필드는 클라이언트가 합성해 MinigameStartCommon 호환 형태로 채운다.
// (BE handover 문서: matchId+serverNow 추가 시 이 normalize 단순화 가능)
function normalizeBulletStart(raw: unknown): BulletDodgeMatchInfo | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const seed = typeof r.seed === 'number' ? r.seed : null
  const scheduledStartAt =
    typeof r.serverStartAt === 'number'
      ? r.serverStartAt
      : typeof r.scheduledStartAt === 'number'
        ? r.scheduledStartAt
        : null
  if (seed === null || scheduledStartAt === null) return null
  return {
    matchId:
      typeof r.matchId === 'string'
        ? r.matchId
        : `bullet-${seed}-${scheduledStartAt}`,
    serverNow: typeof r.serverNow === 'number' ? r.serverNow : Date.now(),
    scheduledStartAt,
    seed,
    gameDurationSec: Number(r.gameDurationSec) || 60,
    phaseDurationSec: Number(r.phaseDurationSec) || 10,
  }
}

export default function App({ roomId, socket, myNickname, onEnd }: AppProps): ReactElement {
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

  // 공용 START/READY 라이프사이클: buffer consume + ROOM/PRIVATE 구독 + READY publish.
  // UPDATE/END는 같은 채널을 타고 오므로 extraEvents에서 분기 처리.
  const matchInfo = useMinigameSync<BulletDodgeMatchInfo>({
    startEvent: 'BULLET_DODGE_START',
    readyEvent: 'BULLET_DODGE_READY',
    socket,
    roomId,
    normalize: normalizeBulletStart,
    extraEvents: {
      BULLET_DODGE_UPDATE: (p) =>
        setLastEvent(p as BulletDodgeUpdatePayload),
      BULLET_DODGE_END: (p) => setEndResult(p as BulletDodgeEndPayload),
    },
  })

  const seed = matchInfo?.seed ?? null
  const serverStartAt = matchInfo?.scheduledStartAt ?? null

  // 새 매치 도착 시 per-round 상태 리셋 (matchId가 같으면 noop)
  // matchInfo 객체 ref가 매 START 메시지마다 새로 생성되므로 matchId만 deps로 사용.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!matchInfo) return
    setIntroDone(Date.now() >= matchInfo.scheduledStartAt)
    setEndResult(null)
    setLastEvent(null)
    setIsLocalEnded(false)
    onEndSentRef.current = false
  }, [matchInfo?.matchId])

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

// BulletDodgeStartPayload는 normalizeBulletStart로 흡수됨 (BulletDodgeMatchInfo 참고).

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

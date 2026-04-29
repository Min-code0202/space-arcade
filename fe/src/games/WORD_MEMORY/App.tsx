import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import type { Client } from '@stomp/stompjs'
import { WordMemoryGame } from './WordMemoryGame'
import './WordMemoryGame.css'

/**
 * WordMemory 통합 셸 어댑터.
 *
 * [책임]
 *   - STOMP 구독: /topic/room/{roomId}, /user/queue/private
 *   - WORD_MEMORY_JOIN 송신 (BE.start()이 GAME_LOAD 후 3초 뒤 실행되므로 3.5초 대기 후 송신)
 *   - WORD_MEMORY_START 수신 → words/serverStartAt 추출 → WordMemoryGame 마운트
 *   - WordMemoryGame.onProgress → WORD_MEMORY_PROGRESS envelope 송신
 *   - WordMemoryGame.onComplete → WORD_MEMORY_SUBMIT envelope 송신 (correctWords[])
 *   - WORD_MEMORY_END 수신 → 결과 화면 + 셸에 onEnd 알림
 *
 * [BE 프로토콜]
 *   서버→클라: WORD_MEMORY_START / WORD_MEMORY_LEADERBOARD / WORD_MEMORY_END
 *   클라→서버: WORD_MEMORY_JOIN / WORD_MEMORY_PROGRESS / WORD_MEMORY_SUBMIT
 */

const PRIVATE_QUEUE = '/user/queue/private'
const ROOM_TOPIC = (roomId: string) => `/topic/room/${roomId}`

/**
 * BE GameService.DELAY_SECONDS = 3 (loadNextGame 후 3초 뒤 GameHandler.start() 호출).
 * start() 전에 JOIN 보내면 BE의 sessions가 비어 무시됨 → 3.5초 후 송신.
 */
const JOIN_DELAY_MS = 3500

interface AppProps {
  roomId: string
  myNickname: string
  socket: Client
  onEnd: (score: number) => void
}

export default function App({ roomId, myNickname, socket, onEnd }: AppProps): ReactElement {
  const [startPayload, setStartPayload] = useState<WordMemoryStartPayload | null>(null)
  const [endResult, setEndResult] = useState<WordMemoryEndPayload | null>(null)

  // 가장 최근 score를 저장 — END 신호가 와도 onEnd에 점수 넘겨주기 위함
  const lastScoreRef = useRef(0)

  useEffect(() => {
    if (!socket || !roomId) return

    const dispatch = (message: { body: string }) => {
      try {
        const env = JSON.parse(message.body) as { eventType?: string; payload?: unknown }
        switch (env.eventType) {
          case 'WORD_MEMORY_START':
            setStartPayload(env.payload as WordMemoryStartPayload)
            setEndResult(null)
            return
          case 'WORD_MEMORY_LEADERBOARD':
            // TODO: 사이드바 라이브 랭킹 UI 연결 시 여기서 처리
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

    const subRoom = socket.subscribe(ROOM_TOPIC(roomId), dispatch)
    const subPrivate = socket.subscribe(PRIVATE_QUEUE, dispatch)

    const joinTimer = setTimeout(() => {
      socket.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({ eventType: 'WORD_MEMORY_JOIN', payload: null }),
      })
    }, JOIN_DELAY_MS)

    return () => {
      clearTimeout(joinTimer)
      try { subRoom.unsubscribe() } catch { /* ignore */ }
      try { subPrivate.unsubscribe() } catch { /* ignore */ }
    }
  }, [socket, roomId])

  const handleProgress = useCallback(
    (progress: { score: number }) => {
      lastScoreRef.current = progress.score
      socket?.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({
          eventType: 'WORD_MEMORY_PROGRESS',
          payload: { score: progress.score },
        }),
      })
    },
    [socket, roomId],
  )

  const handleComplete = useCallback(
    (result: { score: number; detail: string; correctWords: string[] }) => {
      lastScoreRef.current = result.score
      socket?.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({
          eventType: 'WORD_MEMORY_SUBMIT',
          payload: { correctWords: result.correctWords },
        }),
      })
    },
    [socket, roomId],
  )

  // 라운드 종료 신호 수신 → 결과 보여주고 셸에 onEnd 알림
  useEffect(() => {
    if (!endResult) return
    const myRow = endResult.rankings.find((r) => r.nickname === myNickname)
    onEnd(myRow?.score ?? lastScoreRef.current)
  }, [endResult, myNickname, onEnd])

  if (endResult) {
    return <RoundResultView result={endResult} />
  }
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
      onReady={() => { /* 통합 셸에서는 별도 처리 없음 */ }}
      onProgress={handleProgress}
      onComplete={handleComplete}
    />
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

function RoundResultView({ result }: { result: WordMemoryEndPayload }): ReactElement {
  return (
    <div style={overlayStyle}>
      <div style={{ fontSize: 24, marginBottom: 16, fontWeight: 'bold' }}>라운드 종료</div>
      <ol style={{ margin: 0, padding: 0, listStyle: 'none', textAlign: 'left' }}>
        {result.rankings.map((r) => (
          <li key={r.userId} style={{ padding: '4px 0', fontSize: 16 }}>
            {r.rank}위 — {r.nickname}: {r.score}점{' '}
            <span style={{ opacity: 0.7, fontSize: 13 }}>({r.detail})</span>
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

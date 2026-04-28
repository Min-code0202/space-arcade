import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import { useParams } from 'react-router-dom'
import type { GameModuleProps } from '../../types/game'
import { WordMemoryGame } from './WordMemoryGame'
import './WordMemoryGame.css'

/**
 * fe 통합 셸이 GAME_REGISTRY를 통해 마운트하는 진입점.
 *
 * - 마스터 GameModuleProps의 socket(StompClient)을 그대로 재사용 (별도 connect 안 함)
 * - roomId는 react-router의 useParams로 추출 (`/rooms/:roomId/game`)
 * - WORD_MEMORY_* 이벤트는 게임 전용이라 여기서 직접 구독/발신
 *
 * [BE 프로토콜]
 *   서버→클라: WORD_MEMORY_START / WORD_MEMORY_LEADERBOARD / WORD_MEMORY_END
 *   클라→서버: WORD_MEMORY_JOIN / WORD_MEMORY_PROGRESS / WORD_MEMORY_SUBMIT
 */
export default function WordMemoryShellAdapter(props: GameModuleProps): ReactElement {
  const { socket, myNickname, onEnd } = props
  const { roomId } = useParams<{ roomId: string }>()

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

    const subRoom = socket.subscribe(`/topic/room/${roomId}`, dispatch)
    const subPrivate = socket.subscribe('/user/queue/private', dispatch)

    // 마운트 시점에는 BE GameHandler.start()가 이미 실행됐다고 가정.
    // 그래도 안전하게 약간 지연 후 JOIN — 셸 mount와 BE start가 미세하게 어긋날 수 있음.
    const joinTimer = setTimeout(() => {
      socket.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({ eventType: 'WORD_MEMORY_JOIN', payload: null }),
      })
    }, 500)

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
    <div style={{ width: '100%', height: '100%' }}>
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
    </div>
  )
}

// ============================================================
//  서브 뷰 (간단한 임시 UI)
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

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import SpaceBackground from '../components/SpaceBackground'
import SlotReveal from '../components/SlotReveal'
import { useWipeNavigate } from '../components/PageTransition'
import { useUserStore } from '../store/userStore'
import { useSocketStore } from '../store/socketStore'
import { useRoomSocket } from '../hooks/useRoomSocket'
import type {
  GameModuleProps,
  LoadMinigamePayload,
  StartMinigamePayload,
  RankPayload,
  EndRoomPayload,
  Player,
  RankEntry,
  Timer,
} from '../types/game'

// ─── Game module registry ─────────────────────────────────────────────────────
// 각 게임은 React.lazy로 dynamic import — 라우트 진입 시점까지 다운로드 지연.
// 결과: 초기 페이지 로드 사이즈 ↓, 게임 미선택 시 코드 다운로드 안 함.
const GAME_REGISTRY: Record<string, React.FC<GameModuleProps>> = {
  DASH_DASH:      lazy(() => import('../games/dash-dash/ShellAdapter')),
  IN_THE_HEXAGON: lazy(() => import('../games/in-the-hexagon/ShellAdapter')),
  // DRAWING: lazy(() => import('../games/drawing/ShellAdapter')),
  // SPEED_KEYBOARD: lazy(() => import('../games/speed-keyboard/ShellAdapter')),
}

function PlaceholderGame({ timer, onEnd }: GameModuleProps) {
  const elapsed = Date.now() - new Date(timer.serverStartedAt).getTime()
  const remaining = Math.max(0, timer.durationSeconds * 1000 - elapsed)
  const [msLeft, setMsLeft] = useState(remaining)

  useEffect(() => {
    const id = setInterval(() => {
      setMsLeft((prev) => {
        if (prev <= 100) { clearInterval(id); onEnd(Math.floor(Math.random() * 100)); return 0 }
        return prev - 100
      })
    }, 100)
    return () => clearInterval(id)
  }, [])

  return (
    <div className="flex flex-col items-center justify-center gap-6">
      <p className="text-white/40 text-sm">게임 모듈 준비 중</p>
      <p className="text-6xl font-bold tabular-nums">{(msLeft / 1000).toFixed(1)}</p>
    </div>
  )
}
// ─────────────────────────────────────────────────────────────────────────────

type Phase =
  | { kind: 'loading' }
  | { kind: 'selecting'; GameComponent: React.FC<GameModuleProps>; gameType: string; gameTitle?: string }
  | { kind: 'playing'; GameComponent: React.FC<GameModuleProps>; timer: Timer; config: unknown; players: Player[] }
  | { kind: 'minigame-result'; result: RankPayload }
  | { kind: 'between-games'; leaderboard: RankPayload }

export default function GamePage() {
  const { roomId } = useParams<{ roomId: string }>()
  const navigate = useNavigate()
  const wipeNavigate = useWipeNavigate()
  const nickname = useUserStore((s) => s.nickname)
  const client = useSocketStore((s) => s.client)
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' })
  const [liveRanking, setLiveRanking] = useState<RankEntry[]>([])
  const playersRef = useRef<Player[]>([])

  // 슬롯 reveal 완료/타이머 도착 동기화 — 둘 다 충족돼야 playing 진입
  const slotDoneRef = useRef(false)
  const pendingTimerRef = useRef<Timer | null>(null)

  // selecting → playing 전환 (slot 완료 + timer 둘 다 있을 때 호출)
  const tryStartPlaying = useCallback(() => {
    if (!slotDoneRef.current || !pendingTimerRef.current) return
    const timer = pendingTimerRef.current
    pendingTimerRef.current = null
    setPhase((prev) => {
      if (prev.kind !== 'selecting') return prev
      return {
        kind: 'playing',
        GameComponent: prev.GameComponent,
        timer,
        config: null,
        players: playersRef.current,
      }
    })
  }, [])

  useRoomSocket(roomId, (event) => {
    if (event.eventType === 'GAME_LOAD') {
      const payload = event.payload as LoadMinigamePayload
      // GAME_LOAD payload에 gameType 포함 — REST fetch 생략하고 즉시 슬롯 시작
      // (옛 fallback: gameId만 오면 fetch 필요했지만 백엔드 표준이 gameType 동봉)
      const gameType = payload.gameType ?? ''
      const gameTitle = payload.title
      const GameComponent = GAME_REGISTRY[gameType] ?? PlaceholderGame
      slotDoneRef.current = false
      pendingTimerRef.current = null
      setPhase({ kind: 'selecting', GameComponent, gameType, gameTitle })
    }

    if (event.eventType === 'START_MINIGAME') {
      const { timer } = event.payload as StartMinigamePayload
      // selecting 단계에서 슬롯 끝나야 playing — pending에 저장해두고 tryStartPlaying
      pendingTimerRef.current = timer
      tryStartPlaying()
    }

    if (event.eventType === 'RANK_MINIGAME') {
      const result = event.payload as RankPayload
      setPhase({ kind: 'minigame-result', result })
      setTimeout(() => setPhase({ kind: 'loading' }), 5000)
    }

    if (event.eventType === 'GAME_INTERMEDIATE_RANK') {
      const leaderboard = event.payload as RankPayload
      setLiveRanking(leaderboard.participants)
      setPhase({ kind: 'between-games', leaderboard })
      setTimeout(() => setPhase({ kind: 'loading' }), 5000)
    }

    if (event.eventType === 'GAME_END') {
      const payload = event.payload as EndRoomPayload
      wipeNavigate(`/rooms/${roomId}/result`)
      navigate(`/rooms/${roomId}/result`, { state: payload })
    }
  })

  const handleGameEnd = (score: number) => {
    const client = useSocketStore.getState().client
    if (!client?.connected || !roomId) return
    client.publish({
      destination: `/app/room/${roomId}`,
      body: JSON.stringify({ eventType: 'END_MINIGAME', payload: { score } }),
    })
    setPhase({ kind: 'loading' })
  }

  return (
    <div className="relative flex flex-col min-h-screen text-white">
      <SpaceBackground />

      <AnimatePresence mode="wait">

        {/* ── 게임 로딩 중 ── */}
        {phase.kind === 'loading' && (
          <motion.div
            key="loading"
            className="absolute inset-0 flex flex-col items-center justify-center gap-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="w-16 h-16 border-4 border-purple-400 border-t-transparent rounded-full"
              animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
            />
            <p className="text-white/50">다음 게임 준비 중...</p>
          </motion.div>
        )}

        {/* ── 슬롯 reveal — GAME_LOAD 직후 ~3s ── */}
        {phase.kind === 'selecting' && (
          <motion.div
            key="selecting"
            className="absolute inset-0 flex flex-col items-center justify-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <SlotReveal
              gameType={phase.gameType}
              gameTitle={phase.gameTitle}
              durationMs={2500}
              onComplete={() => {
                slotDoneRef.current = true
                tryStartPlaying()
              }}
            />
          </motion.div>
        )}

        {/* ── 게임 플레이 ── */}
        {phase.kind === 'playing' && (
          <motion.div
            key="playing"
            className="absolute inset-0 flex flex-col items-center justify-center"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
          >
            <Suspense fallback={
              <div className="flex flex-col items-center gap-3 text-white/50">
                <div className="w-12 h-12 border-4 border-purple-400 border-t-transparent rounded-full animate-spin" />
                <p>게임 모듈 다운로드 중...</p>
              </div>
            }>
              <phase.GameComponent
                config={phase.config}
                timer={phase.timer}
                players={phase.players}
                myNickname={nickname ?? ''}
                liveRanking={liveRanking}
                socket={client!}
                onEnd={handleGameEnd}
              />
            </Suspense>
          </motion.div>
        )}

        {/* ── 미니게임 결과 ── */}
        {phase.kind === 'minigame-result' && (
          <motion.div
            key="minigame-result"
            className="absolute inset-0 flex flex-col items-center justify-center gap-8 px-8"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -30 }}
          >
            <p className="text-white/50 tracking-widest text-sm uppercase">게임 결과</p>
            <div className="flex flex-col items-center gap-2">
              <p className="text-5xl font-bold text-purple-300">{phase.result.rank}위</p>
              <p className="text-xl text-white/70">{phase.result.score.toLocaleString()}점</p>
            </div>
            <RankTable entries={phase.result.participants} myNickname={nickname ?? ''} />
            <p className="text-white/30 text-sm">5초 후 다음 게임...</p>
          </motion.div>
        )}

        {/* ── 중간 리더보드 ── */}
        {phase.kind === 'between-games' && (
          <motion.div
            key="between-games"
            className="absolute inset-0 flex flex-col items-center justify-center gap-8 px-8"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -30 }}
          >
            <p className="text-white/50 tracking-widest text-sm uppercase">누적 순위</p>
            <div className="flex flex-col items-center gap-2">
              <p className="text-5xl font-bold text-purple-300">{phase.leaderboard.rank}위</p>
              <p className="text-xl text-white/70">{phase.leaderboard.score.toLocaleString()}점</p>
            </div>
            <RankTable entries={phase.leaderboard.participants} myNickname={nickname ?? ''} />
            <p className="text-white/30 text-sm">5초 후 다음 게임...</p>
          </motion.div>
        )}

      </AnimatePresence>

      {/* DEV 패널 */}
      {import.meta.env.DEV && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 bg-black/80 border border-white/20 rounded-xl p-4 text-xs">
          <p className="text-white/40 font-bold mb-1">DEV</p>
          <button
            onClick={() => {
              setPhase({
                kind: 'selecting',
                GameComponent: PlaceholderGame,
                gameType: 'DASH_DASH',
                gameTitle: '대쉬대쉬',
              })
            }}
            className="px-3 py-1.5 rounded-lg bg-yellow-600/40 hover:bg-yellow-500/40 text-white/80 transition"
          >
            슬롯 reveal 시뮬
          </button>
          <button
            onClick={() => {
              const mockTimer: Timer = {
                durationSeconds: 10,
                serverNow: new Date().toISOString(),
                serverStartedAt: new Date().toISOString(),
              }
              setPhase({ kind: 'playing', GameComponent: PlaceholderGame, timer: mockTimer, config: null, players: [] })
            }}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 transition"
          >
            START_MINIGAME 시뮬
          </button>
          <button
            onClick={() => {
              const mockRank: RankPayload = { rank: 2, score: 420, participants: [
                { nickname: '우주인#9999', rank: 1, score: 580 },
                { nickname: nickname ?? '나', rank: 2, score: 420 },
                { nickname: '플레이어#1234', rank: 3, score: 300 },
              ]}
              setPhase({ kind: 'minigame-result', result: mockRank })
              setTimeout(() => setPhase({ kind: 'loading' }), 5000)
            }}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 transition"
          >
            RANK_MINIGAME 시뮬
          </button>
          <button
            onClick={() => {
              const mockRank: RankPayload = { rank: 1, score: 1200, participants: [
                { nickname: nickname ?? '나', rank: 1, score: 1200 },
                { nickname: '우주인#9999', rank: 2, score: 980 },
                { nickname: '플레이어#1234', rank: 3, score: 750 },
              ]}
              setPhase({ kind: 'between-games', leaderboard: mockRank })
              setTimeout(() => setPhase({ kind: 'loading' }), 5000)
            }}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 transition"
          >
            GAME_INTERMEDIATE_RANK 시뮬
          </button>
          <button
            onClick={() => navigate(`/rooms/${roomId}/result`, { state: {
              title: '테스트 방',
              rank: 1,
              score: 2500,
              participants: [
                { nickname: nickname ?? '나', rank: 1, score: 2500 },
                { nickname: '우주인#9999', rank: 2, score: 1980 },
                { nickname: '플레이어#1234', rank: 3, score: 1450 },
              ],
            }})}
            className="px-3 py-1.5 rounded-lg bg-purple-600/60 hover:bg-purple-500/60 text-white transition"
          >
            GAME_END 시뮬
          </button>
        </div>
      )}
    </div>
  )
}

function RankTable({ entries, myNickname }: { entries: RankEntry[]; myNickname: string }) {
  return (
    <div className="w-full max-w-sm flex flex-col gap-2">
      {entries.map((e) => (
        <div
          key={e.nickname}
          className={`flex items-center justify-between px-4 py-2.5 rounded-xl border ${
            e.nickname === myNickname
              ? 'border-purple-400/60 bg-purple-600/20 text-white'
              : 'border-white/10 bg-black/30 text-white/70'
          }`}
        >
          <div className="flex items-center gap-3">
            <span className="w-6 text-center font-bold text-sm">
              {e.rank === 1 ? '🥇' : e.rank === 2 ? '🥈' : e.rank === 3 ? '🥉' : `${e.rank}`}
            </span>
            <span className="text-sm">{e.nickname}</span>
          </div>
          <span className="text-sm font-semibold tabular-nums">{e.score.toLocaleString()}</span>
        </div>
      ))}
    </div>
  )
}

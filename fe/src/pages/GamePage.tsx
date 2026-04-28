import { useEffect, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import SpaceBackground from '../components/SpaceBackground'
import { useWipeNavigate } from '../components/PageTransition'
import { useUserStore } from '../store/userStore'
import { useRoomStore } from '../store/roomStore'
import { useSocketStore } from '../store/socketStore'
import { useRoomSocket } from '../hooks/useRoomSocket'
import type {
  GameModuleProps,
  GameLoadPayload,
  RankPayload,
  EndRoomPayload,
  Player,
  RankEntry,
  Timer,
} from '../types/game'

// ─── Game module registry (자동 매핑) ─────────────────────────────────────────
// fe/src/games/<GameType>/ShellAdapter.tsx 패턴을 자동 수집.
// 새 게임 추가 시 폴더만 만들면 GAME_REGISTRY에 자동 등록됨.
const modules = import.meta.glob<{ default: React.FC<GameModuleProps> }>(
  '../games/*/ShellAdapter.tsx',
  { eager: true },
)
const GAME_REGISTRY: Record<string, React.FC<GameModuleProps>> = Object.fromEntries(
  Object.entries(modules)
    .map(([path, mod]) => {
      const gameType = path.match(/\/games\/([^/]+)\//)?.[1]
      return gameType ? ([gameType, mod.default] as const) : null
    })
    .filter((entry): entry is readonly [string, React.FC<GameModuleProps>] => entry !== null),
)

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

  // store에 보관된 GAME_LOAD를 phase 'playing'으로 띄움.
  // 결과 화면(minigame-result / between-games) 중이면 phase를 유지해
  // setTimeout이 끝날 때까지 대기 (그 후 force=true로 다시 호출됨).
  // force=true이면 게이트 무시하고 강제 transition (between-games 5초 종료 시점).
  const advanceToNextGame = (force = false) => {
    const next = useRoomStore.getState().currentGameLoad
    if (!next) return
    setPhase((prev) => {
      if (!force && (prev.kind === 'minigame-result' || prev.kind === 'between-games')) {
        return prev
      }
      const GameComponent = GAME_REGISTRY[next.gameType] ?? PlaceholderGame
      useRoomStore.getState().setCurrentGameLoad(null)
      return {
        kind: 'playing',
        GameComponent,
        timer: next.timer,
        config: next.config,
        players: playersRef.current,
      }
    })
  }

  // store의 currentGameLoad가 채워질 때마다 진입 시도 (마운트 시 + GAME_LOAD 도착 시 모두 커버).
  // useSocketLifecycle 전역 구독이 store에 보관해도 GamePage가 자동 반응.
  const currentGameLoad = useRoomStore((s) => s.currentGameLoad)
  useEffect(() => {
    if (currentGameLoad) advanceToNextGame()
  }, [currentGameLoad])

  useRoomSocket(roomId, (event) => {
    if (event.eventType === 'GAME_LOAD') {
      const payload = event.payload as GameLoadPayload
      // BE는 GAME_INTERMEDIATE_RANK 직후(수ms 차이) GAME_LOAD를 보냄.
      // 결과 화면 표시 중이면 phase는 유지하고 store에만 보관 →
      // 결과 화면 5초 setTimeout이 끝날 때 advanceToNextGame이 꺼냄.
      useRoomStore.getState().setCurrentGameLoad(payload)
      setPhase((prev) => {
        if (prev.kind === 'minigame-result' || prev.kind === 'between-games') {
          return prev
        }
        const GameComponent = GAME_REGISTRY[payload.gameType] ?? PlaceholderGame
        return {
          kind: 'playing',
          GameComponent,
          timer: payload.timer,
          config: payload.config,
          players: playersRef.current,
        }
      })
    }

    if (event.eventType === 'RANK_MINIGAME') {
      const result = event.payload as RankPayload
      setPhase({ kind: 'minigame-result', result })
      setTimeout(() => advanceToNextGame(true), 5000)
    }

    if (event.eventType === 'GAME_INTERMEDIATE_RANK') {
      // BE payload: RankEntry[] (자기 rank/score는 nickname으로 찾는다)
      const ranks = event.payload as RankEntry[]
      const me = ranks.find((r) => r.nickname === (nickname ?? ''))
      const leaderboard: RankPayload = {
        rank: me?.rank ?? 0,
        score: me?.score ?? 0,
        participants: ranks,
      }
      setLiveRanking(ranks)
      setPhase({ kind: 'between-games', leaderboard })
      setTimeout(() => advanceToNextGame(true), 5000)
    }

    if (event.eventType === 'GAME_END') {
      // BE payload: RankEntry[] (자기 rank/score는 nickname으로 찾는다)
      const ranks = event.payload as RankEntry[]
      const me = ranks.find((r) => r.nickname === (nickname ?? ''))
      const payload: EndRoomPayload = {
        title: useRoomStore.getState().title ?? '',
        rank: me?.rank ?? 0,
        score: me?.score ?? 0,
        participants: ranks,
      }
      // GAME_INTERMEDIATE_RANK가 1ms 전 도착해 between-games를 띄워둔 상태라서,
      // 결과 화면 노출 시간을 확보하기 위해 5초 뒤에 ResultPage로 넘긴다.
      // GAME_END payload가 가장 최신이므로 between-games leaderboard도 한 번 덮어씀.
      const leaderboard: RankPayload = {
        rank: me?.rank ?? 0,
        score: me?.score ?? 0,
        participants: ranks,
      }
      setLiveRanking(ranks)
      setPhase({ kind: 'between-games', leaderboard })
      setTimeout(() => {
        wipeNavigate(`/rooms/${roomId}/result`, { state: payload })
      }, 5000)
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

        {/* ── 게임 플레이 ── */}
        {phase.kind === 'playing' && (
          <motion.div
            key="playing"
            className="absolute inset-0 flex flex-col items-center justify-center"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
          >
            <phase.GameComponent
              config={phase.config}
              timer={phase.timer}
              players={phase.players}
              myNickname={nickname ?? ''}
              liveRanking={liveRanking}
              socket={client!}
              onEnd={handleGameEnd}
            />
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
              const mockTimer: Timer = {
                durationSeconds: 30,
                serverNow: new Date().toISOString(),
                serverStartedAt: new Date().toISOString(),
              }
              const firstGameType = Object.keys(GAME_REGISTRY)[0] ?? ''
              const GameComponent = GAME_REGISTRY[firstGameType] ?? PlaceholderGame
              setPhase({ kind: 'playing', GameComponent, timer: mockTimer, config: '', players: [] })
            }}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 transition"
          >
            GAME_LOAD 시뮬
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

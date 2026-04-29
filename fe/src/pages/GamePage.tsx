import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import SpaceBackground from '../components/SpaceBackground'
import SlotReveal from '../components/SlotReveal'
import PortalTransition from '../components/PortalTransition'
import { useWipeNavigate } from '../components/PageTransition'
import { useUserStore } from '../store/userStore'
import { useRoomStore } from '../store/roomStore'
import { useSocketStore } from '../store/socketStore'
import { registerRoomListener, unregisterRoomListener } from '../lib/roomEvents'
import type {
  GameModuleProps,
  RankPayload,
  EndRoomPayload,
  Player,
  RankEntry,
  Timer,
  SocketEvent,
} from '../types/game'

// ─── Game module registry (자동 매핑 + lazy) ──────────────────────────────────
// fe/src/games/<GAME_TYPE>/ShellAdapter.tsx 패턴을 자동 수집 → React.lazy로 감싸 코드 분할.
// 폴더명이 곧 백엔드 gameType (UPPER_SNAKE_CASE).
const modules = import.meta.glob<{ default: React.FC<GameModuleProps> }>(
  '../games/*/ShellAdapter.tsx',
)
const GAME_REGISTRY: Record<string, React.FC<GameModuleProps>> = Object.fromEntries(
  Object.entries(modules).flatMap(([path, importer]) => {
    const gameType = path.match(/\/games\/([^/]+)\//)?.[1]
    return gameType ? [[gameType, lazy(importer)] as const] : []
  }),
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
  | { kind: 'selecting'; GameComponent: React.FC<GameModuleProps>; gameType: string; gameTitle?: string; timer: Timer; config: unknown }
  | { kind: 'warping'; GameComponent: React.FC<GameModuleProps>; gameType: string; timer: Timer; config: unknown }
  | { kind: 'playing'; GameComponent: React.FC<GameModuleProps>; timer: Timer; config: unknown; players: Player[] }
  | { kind: 'minigame-result'; result: RankPayload }
  | { kind: 'between-games'; leaderboard: RankPayload }

const PORTAL_DURATION_MS = 1200

export default function GamePage() {
  const { roomId } = useParams<{ roomId: string }>()
  const wipeNavigate = useWipeNavigate()
  const nickname = useUserStore((s) => s.nickname)
  const client = useSocketStore((s) => s.client)
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' })
  const [liveRanking, setLiveRanking] = useState<RankEntry[]>([])
  const playersRef = useRef<Player[]>([])

  // store에 보관된 GAME_LOAD를 phase 'selecting'(슬롯 reveal)으로 띄움.
  // SlotReveal onComplete가 'playing'으로 전환 — timer는 selecting 단계에서 보관.
  // 결과 화면(minigame-result / between-games) 중이면 phase를 유지해 setTimeout 종료 후
  // force=true로 다시 호출됨.
  const advanceToNextGame = useCallback((force = false) => {
    const next = useRoomStore.getState().currentGameLoad
    if (!next) return
    setPhase((prev) => {
      if (!force && (prev.kind === 'minigame-result' || prev.kind === 'between-games')) {
        return prev
      }
      const GameComponent = GAME_REGISTRY[next.gameType] ?? PlaceholderGame
      useRoomStore.getState().setCurrentGameLoad(null)
      return {
        kind: 'selecting',
        GameComponent,
        gameType: next.gameType,
        gameTitle: next.title,
        timer: next.timer,
        config: next.config,
      }
    })
  }, [])

  // selecting → warping (SlotReveal onComplete) → playing (Portal onComplete)
  // 슬롯 착지 후 포탈 진입 → 게임 mount까지 시각적으로 끊김 없음.
  const enterWarping = useCallback(() => {
    setPhase((prev) => {
      if (prev.kind !== 'selecting') return prev
      return {
        kind: 'warping',
        GameComponent: prev.GameComponent,
        gameType: prev.gameType,
        timer: prev.timer,
        config: prev.config,
      }
    })
  }, [])

  const enterPlaying = useCallback(() => {
    setPhase((prev) => {
      if (prev.kind !== 'warping') return prev
      return {
        kind: 'playing',
        GameComponent: prev.GameComponent,
        timer: prev.timer,
        config: prev.config,
        players: playersRef.current,
      }
    })
  }, [])

  // store의 currentGameLoad가 채워질 때마다 진입 시도 (마운트 시 + GAME_LOAD 도착 시 모두 커버).
  // useSocketLifecycle 전역 구독이 store에 보관해도 GamePage가 자동 반응.
  const currentGameLoad = useRoomStore((s) => s.currentGameLoad)
  useEffect(() => {
    if (currentGameLoad) advanceToNextGame()
  }, [currentGameLoad, advanceToNextGame])

  // 방 브로드캐스트 이벤트 listener 등록.
  // GAME_LOAD는 useSocketLifecycle이 store에 저장 → useEffect[currentGameLoad]에서 advanceToNextGame이 처리하므로 여기선 다루지 않음.
  const handlerRef = useRef<(event: SocketEvent) => void>(() => {})
  handlerRef.current = (event) => {
    if (event.eventType === 'RANK_MINIGAME') {
      const result = event.payload as RankPayload
      setPhase({ kind: 'minigame-result', result })
      setTimeout(() => advanceToNextGame(true), 5000)
    }

    if (event.eventType === 'GAME_INTERMEDIATE_RANK') {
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
      const ranks = event.payload as RankEntry[]
      const me = ranks.find((r) => r.nickname === (nickname ?? ''))
      const payload: EndRoomPayload = {
        title: useRoomStore.getState().title ?? '',
        rank: me?.rank ?? 0,
        score: me?.score ?? 0,
        participants: ranks,
      }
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
  }
  useEffect(() => {
    const dispatch = (event: SocketEvent) => handlerRef.current(event)
    registerRoomListener(dispatch)
    return () => unregisterRoomListener(dispatch)
  }, [])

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
              onComplete={enterWarping}
            />
          </motion.div>
        )}

        {/* ── 차원이동 (포탈 진입) ── */}
        {phase.kind === 'warping' && (
          <motion.div
            key="warping"
            className="absolute inset-0"
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <PortalTransition durationMs={PORTAL_DURATION_MS} onComplete={enterPlaying} />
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

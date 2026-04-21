import { useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import SpaceBackground from '../components/SpaceBackground'
import { useSocketStore } from '../store/socketStore'
import { useRoomStore } from '../store/roomStore'
import { useUserStore } from '../store/userStore'
import type { EndRoomPayload, RankEntry } from '../types/game'

const MEDAL: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' }

export default function ResultPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { disconnect } = useSocketStore()
  const { clear: clearRoom } = useRoomStore()
  const nickname = useUserStore((s) => s.nickname)

  const result = location.state as EndRoomPayload | null

  const handleExit = () => {
    disconnect()
    clearRoom()
    navigate('/rooms')
  }

  if (!result) {
    return (
      <div className="relative flex items-center justify-center min-h-screen text-white">
        <SpaceBackground />
        <div className="relative z-10 flex flex-col items-center gap-4">
          <p className="text-white/50">결과 데이터가 없습니다.</p>
          <button onClick={handleExit} className="px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 font-bold transition">
            방 목록으로
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="relative flex flex-col min-h-screen text-white">
      <SpaceBackground />

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-8 py-12 gap-10">

        {/* 타이틀 */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col items-center gap-2"
        >
          <p className="text-white/40 tracking-widest text-sm uppercase">최종 결과</p>
          <p className="text-2xl font-bold text-purple-300">{result.title}</p>
        </motion.div>

        {/* 내 결과 */}
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2 }}
          className="flex flex-col items-center gap-3 bg-black/40 border border-purple-400/30 rounded-2xl px-12 py-8"
        >
          <p className="text-7xl">{MEDAL[result.rank] ?? `${result.rank}위`}</p>
          <p className="text-4xl font-bold">{result.rank}위</p>
          <p className="text-xl text-white/60">{result.score.toLocaleString()}점</p>
        </motion.div>

        {/* 순위표 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="w-full max-w-sm flex flex-col gap-2"
        >
          {result.participants.map((e: RankEntry, i: number) => (
            <motion.div
              key={e.nickname}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.5 + i * 0.05 }}
              className={`flex items-center justify-between px-4 py-3 rounded-xl border ${
                e.nickname === nickname
                  ? 'border-purple-400/60 bg-purple-600/20 text-white'
                  : 'border-white/10 bg-black/30 text-white/70'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="w-6 text-center font-bold text-sm">
                  {MEDAL[e.rank] ?? e.rank}
                </span>
                <span className="text-sm">{e.nickname}</span>
              </div>
              <span className="text-sm font-semibold tabular-nums">{e.score.toLocaleString()}</span>
            </motion.div>
          ))}
        </motion.div>

        {/* 나가기 */}
        <motion.button
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          onClick={handleExit}
          className="px-10 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 font-bold transition"
        >
          방 목록으로
        </motion.button>

      </main>
    </div>
  )
}

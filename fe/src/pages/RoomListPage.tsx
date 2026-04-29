import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import SpaceBackground from '../components/SpaceBackground'
import { useUserStore } from '../store/userStore'
import { useRoomStore } from '../store/roomStore'

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

interface RoomSummary {
  roomId: string
  title: string
  gameCount: number
  estimatedSeconds: number
  status: 'WAITING' | 'PLAYING' | 'FINISHED'
  participantCount: number
}

const STATUS_LABEL: Record<RoomSummary['status'], string> = {
  WAITING: '대기중',
  PLAYING: '진행중',
  FINISHED: '종료',
}

const STATUS_COLOR: Record<RoomSummary['status'], string> = {
  WAITING: 'text-green-400',
  PLAYING: 'text-yellow-400',
  FINISHED: 'text-gray-500',
}

export default function RoomListPage() {
  const navigate = useNavigate()
  const token = useUserStore((s) => s.token)
  const nickname = useUserStore((s) => s.nickname)
  const setRoom = useRoomStore((s) => s.setRoom)
  const setIsHost = useRoomStore((s) => s.setIsHost)

  const [rooms, setRooms] = useState<RoomSummary[]>([])
  const [totalGameCount, setTotalGameCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [createTitle, setCreateTitle] = useState('')
  const [createGameCount, setCreateGameCount] = useState(3)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  const authHeader: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}

  const fetchRooms = async () => {
    setLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/rooms`, {
        headers: { ...authHeader },
        credentials: 'include',
      })
      if (!res.ok) throw new Error()
      const data = await res.json()
      setRooms(data.data ?? [])
    } catch {
      setRooms([])
    } finally {
      setLoading(false)
    }
  }

  const fetchGames = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/games`, {
        headers: { ...authHeader },
        credentials: 'include',
      })
      if (!res.ok) throw new Error()
      const data = await res.json()
      setTotalGameCount(Array.isArray(data.data) ? data.data.length : 0)
    } catch {
      setTotalGameCount(0)
    }
  }

  useEffect(() => {
    fetchRooms()
    fetchGames()
  }, [])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!createTitle.trim()) return
    setCreating(true)
    setCreateError(null)
    try {
      const res = await fetch(`${API_BASE}/api/v1/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        credentials: 'include',
        body: JSON.stringify({ title: createTitle.trim(), gameCount: createGameCount }),
      })
      if (!res.ok) throw new Error()
      const data = await res.json()
      const roomId: string = data.data?.roomId
      setRoom(roomId, createTitle.trim(), createGameCount)
      setIsHost(true)
      navigate(`/rooms/${roomId}`)
    } catch {
      setCreateError('방 생성에 실패했습니다.')
    } finally {
      setCreating(false)
    }
  }

  const handleEnter = (room: RoomSummary) => {
    if (room.status !== 'WAITING') return
    setRoom(room.roomId, room.title, room.gameCount)
    navigate(`/rooms/${room.roomId}`)
  }

  const STATUS_ORDER: Record<RoomSummary['status'], number> = {
    WAITING: 0,
    PLAYING: 1,
    FINISHED: 2,
  }
  const visibleRooms = rooms
    .filter((r) => r.status !== 'FINISHED')
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status])

  return (
    <div className="relative flex flex-col min-h-screen text-white">
      <SpaceBackground />

      <header className="relative z-10 flex items-center justify-between px-8 py-4 border-b border-white/10 bg-black/30 backdrop-blur-sm">
        <h1 className="text-2xl font-bold tracking-widest text-purple-300">우주오락실</h1>
        <div className="flex items-center gap-4">
          <span className="text-white/60 text-sm">{nickname}</span>
          <button
            onClick={() => { setShowCreate(true); setCreateTitle(''); setCreateError(null) }}
            className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 font-semibold transition text-sm"
          >
            방 만들기
          </button>
          <button
            onClick={fetchRooms}
            className="px-4 py-2.5 rounded-xl border border-white/20 hover:border-white/40 text-white/60 hover:text-white transition text-sm"
          >
            새로고침
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 px-8 py-8">
        {loading ? (
          <div className="flex items-center justify-center h-64 text-white/40">불러오는 중...</div>
        ) : visibleRooms.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 gap-4">
            <p className="text-white/40 text-lg">아직 방이 없습니다.</p>
            <button
              onClick={() => { setShowCreate(true); setCreateTitle('') }}
              className="px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 font-semibold transition"
            >
              첫 번째 방 만들기
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {visibleRooms.map((room) => (
              <motion.div
                key={room.roomId}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={room.status === 'WAITING' ? { scale: 1.02 } : {}}
                onClick={() => handleEnter(room)}
                className={[
                  'flex flex-col gap-3 p-5 rounded-2xl border bg-black/40 backdrop-blur-sm transition',
                  room.status === 'WAITING'
                    ? 'border-white/20 hover:border-purple-400/60 cursor-pointer'
                    : 'border-white/10 opacity-50 cursor-not-allowed',
                ].join(' ')}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-base leading-snug line-clamp-2">{room.title}</p>
                  <span className={`text-xs font-medium shrink-0 mt-0.5 ${STATUS_COLOR[room.status]}`}>
                    {STATUS_LABEL[room.status]}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm text-white/50">
                  <span>게임 {room.gameCount}개</span>
                  <span>{room.participantCount} / 100명</span>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </main>

      <AnimatePresence>
        {showCreate && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => { if (e.target === e.currentTarget) setShowCreate(false) }}
          >
            <motion.div
              className="w-full max-w-sm mx-4 bg-[#120820] border border-white/20 rounded-2xl p-8"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: 'spring', damping: 20, stiffness: 300 }}
            >
              <h2 className="text-xl font-bold mb-6 text-purple-300">방 만들기</h2>
              <form onSubmit={handleCreate} className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <label className="text-sm text-white/60">방 이름</label>
                  <input
                    type="text"
                    value={createTitle}
                    onChange={(e) => setCreateTitle(e.target.value)}
                    placeholder="방 이름을 입력하세요"
                    maxLength={30}
                    autoFocus
                    className="px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder-white/40 outline-none focus:border-purple-400 transition"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-sm text-white/60">게임 수</label>
                  <div className="grid grid-cols-5 gap-2">
                    {Array.from({ length: totalGameCount }, (_, i) => i + 1).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setCreateGameCount(n)}
                        className={[
                          'py-2.5 rounded-xl border text-sm font-semibold transition',
                          createGameCount === n
                            ? 'border-purple-400 bg-purple-600 text-white'
                            : 'border-white/20 text-white/50 hover:border-white/40',
                        ].join(' ')}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
                {createError && <p className="text-red-400 text-sm">{createError}</p>}
                <div className="flex gap-3 mt-2">
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    className="flex-1 py-3 rounded-xl border border-white/20 text-white/60 hover:text-white transition"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    disabled={creating || !createTitle.trim()}
                    className="flex-1 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 font-bold transition"
                  >
                    {creating ? '생성 중...' : '만들기'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

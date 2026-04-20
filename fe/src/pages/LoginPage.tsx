import { useState } from 'react'
import { motion } from 'framer-motion'
import SpaceBackground from '../components/SpaceBackground'
import titleImg from '../assets/title-nobg.png'
import { useUserStore } from '../store/userStore'
import { useWipeNavigate } from '../components/PageTransition'

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

export default function LoginPage() {
  const [nickname, setNickname] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const wipeNavigate = useWipeNavigate()
  const setUser = useUserStore((s) => s.setUser)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nickname.trim()) return

    setLoading(true)
    setError(null)

    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/sign-in`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ nickname: nickname.trim() }),
      })

      if (!res.ok) throw new Error('sign-in failed')

      const token = res.headers.get('Authorization')?.replace('Bearer ', '') ?? ''
      const data = await res.json()
      setUser(data.data?.nickname ?? nickname, token)
      wipeNavigate('/rooms')
    } catch {
      setError('입장에 실패했습니다. 다시 시도해주세요.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative flex flex-col items-center justify-center min-h-screen">
      <SpaceBackground />

      <motion.img
        src={titleImg}
        alt="우주오락실"
        className="w-[630px] mb-12 drop-shadow-lg"
        animate={{ y: [0, -12, 0] }}
        transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
      />

      <form onSubmit={handleSubmit} className="flex flex-col items-center gap-4 w-72 bg-black/40 backdrop-blur-sm px-8 py-8 rounded-2xl border border-white/10">
        <input
          type="text"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          placeholder="닉네임을 입력하세요"
          maxLength={10}
          className="w-full px-4 py-3 rounded-xl bg-white/20 border border-white/50 text-white placeholder-white/70 text-center text-lg outline-none focus:border-purple-300 focus:bg-white/25 transition"
        />
        {error && <p className="text-red-400 text-sm">{error}</p>}
        <button
          type="submit"
          disabled={loading || !nickname.trim()}
          className="w-full py-3 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-lg font-bold transition"
        >
          {loading ? '입장 중...' : '입장하기'}
        </button>
        {import.meta.env.DEV && (
          <button
            type="button"
            onClick={() => wipeNavigate('/rooms')}
            className="w-full py-2 rounded-xl border border-white/20 text-white/40 text-sm hover:text-white/70 transition"
          >
            [DEV] 트랜지션 테스트
          </button>
        )}
      </form>
    </div>
  )
}

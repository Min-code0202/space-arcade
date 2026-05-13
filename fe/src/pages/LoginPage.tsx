import { useState, useEffect } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import SpaceBackground from '../components/SpaceBackground'
import titleImg from '../assets/title-nobg.png'
import { useUserStore } from '../store/userStore'
import { useWipeNavigate } from '../components/PageTransition'
import { validateName } from '../utils/inputValidation'

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

// RequireAuth가 비로그인자를 리다이렉트할 때 location.state.from에 원래 URL을 넣어준다.
type LocationState = { from?: { pathname: string; search?: string } } | null

export default function LoginPage() {
  const [nickname, setNickname] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const wipeNavigate = useWipeNavigate()
  const location = useLocation()
  const setUser = useUserStore((s) => s.setUser)
  const token = useUserStore((s) => s.token)
  const existingNickname = useUserStore((s) => s.nickname)

  // 비로그인 상태에서 /rooms/:roomId 같은 보호 링크로 들어왔으면 로그인 후 그 URL로 복귀.
  // 없으면(직접 / 진입, 또는 게임 진행 중 URL이라 보존 안 한 경우) /rooms로 fallback.
  const from = (location.state as LocationState)?.from
  const redirectTarget = from ? `${from.pathname}${from.search ?? ''}` : '/rooms'

  useEffect(() => {
    if (!error) return
    const t = setTimeout(() => setError(null), 3000)
    return () => clearTimeout(t)
  }, [error])

  // 이미 인증된 사용자가 / 로 들어오면 sign-in 다시 호출되지 않도록 막고 즉시 redirectTarget으로.
  // (재 sign-in 시 BE가 새 토큰 발급 → 이중 토큰/세션 분리 방지)
  if (token && existingNickname) {
    return <Navigate to={redirectTarget} replace />
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const result = validateName(nickname)
    if (!result.valid) {
      setError(result.message)
      return
    }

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
      const finalNickname = data.data?.nickname ?? nickname
      // setUser를 wipe close 후 + navigate 전에 호출 — 그래야 LoginPage의 redirect 분기
      // (`if (token && existingNickname) return <Navigate>`)가 wipe 시작 전에 발화 안 함.
      // 즉시 호출하면 RoomListPage가 wipe 전에 잠깐 보였다가 wipe close → open 깜빡임 발생.
      wipeNavigate(redirectTarget, undefined, () =>
        setUser(finalNickname, token),
      )
    } catch {
      setError('입장에 실패했습니다. 다시 시도해주세요.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative flex flex-col items-center justify-center min-h-screen">
      <SpaceBackground />

      {/* 에러 토스트 알림 */}
      <AnimatePresence>
        {error && (
          <motion.div
            key="error-toast"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
            className="fixed top-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl bg-red-500/90 backdrop-blur-sm border border-red-400 shadow-lg text-white text-sm font-semibold"
          >
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      <motion.img
        src={titleImg}
        alt="우주오락실"
        className="w-[630px] -mb-2 drop-shadow-lg"
        animate={{ y: [0, -12, 0] }}
        transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
      />

      <form onSubmit={handleSubmit} className="flex flex-col items-center gap-4 w-80 bg-black/40 backdrop-blur-sm px-8 py-6 rounded-2xl border border-white/10">
        <input
          type="text"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          placeholder="닉네임을 입력하세요"
          maxLength={10}
          className="w-full px-4 py-3 rounded-xl bg-white/20 border border-white/50 text-white placeholder-white/70 text-center text-lg outline-none focus:border-purple-300 focus:bg-white/25 transition"
        />
        <button
          type="submit"
          disabled={loading || !nickname.trim()}
          className="w-full py-3 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-lg font-bold transition"
        >
          입장하기
        </button>
        {import.meta.env.DEV && (
          <button
            type="button"
            onClick={() => {
              // 닉네임 없이도 RequireAuth 통과시키도록 mock user 주입.
              // (RequireAuth는 token + nickname 둘 다 있어야 보호 라우트 통과시킨다.)
              setUser(nickname.trim() || 'dev', 'dev-token')
              wipeNavigate('/rooms')
            }}
            className="w-full py-2 rounded-xl border border-white/20 text-white/40 text-sm hover:text-white/70 transition"
          >
            [DEV] 트랜지션 테스트
          </button>
        )}
      </form>
    </div>
  )
}

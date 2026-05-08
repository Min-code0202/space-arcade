import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { WipeTransitionProvider } from './components/PageTransition'
import Toast from './components/Toast'
import { useUserStore } from './store/userStore'
import { useToastStore } from './store/toastStore'
import { useSocketLifecycle } from './hooks/useSocketLifecycle'
import LoginPage from './pages/LoginPage'
import RoomListPage from './pages/RoomListPage'
import WaitingRoomPage from './pages/WaitingRoomPage'
import GamePage from './pages/GamePage'
import ResultPage from './pages/ResultPage'
// TEMPORARY — RA_FALL 단독 검증용. 검수 후 삭제 + 라우트 + RA_FALL App.tsx의 socket nullable 제거.
import RaFallTestPage from './pages/RaFallTestPage'

// 진행 중 게임/결과 URL — 비로그인자가 링크로 직접 들어오면 안내 토스트 후 로그인으로.
// 로그인해도 그 URL로 복귀시키지 않음(이미 게임이 진행 중이라 의미 없음).
const IN_GAME_URL_PATTERN = /^\/rooms\/[^/]+\/(game|result)$/

function RequireAuth({ children }: { children: React.ReactNode }) {
  const token = useUserStore((s) => s.token)
  const nickname = useUserStore((s) => s.nickname)
  const location = useLocation()
  const pushToast = useToastStore((s) => s.push)

  const authed = !!token && !!nickname
  const isInGameUrl = IN_GAME_URL_PATTERN.test(location.pathname)

  useEffect(() => {
    if (!authed && isInGameUrl) {
      pushToast('info', '게임이 진행 중입니다')
    }
  }, [authed, isInGameUrl, pushToast])

  if (!authed) {
    // 게임 진행 중 URL은 state 보존 없이 → LoginPage가 /rooms로 fallback.
    // 그 외(/rooms, /rooms/:roomId 대기실)는 from 보존 → 로그인 후 원래 링크로 복귀.
    return (
      <Navigate
        to="/"
        replace
        state={isInGameUrl ? undefined : { from: location }}
      />
    )
  }
  return <>{children}</>
}

function AppShell() {
  useSocketLifecycle()
  return (
    <WipeTransitionProvider>
      <Toast />
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/rooms" element={<RequireAuth><RoomListPage /></RequireAuth>} />
        <Route path="/rooms/:roomId" element={<RequireAuth><WaitingRoomPage /></RequireAuth>} />
        <Route path="/rooms/:roomId/game" element={<RequireAuth><GamePage /></RequireAuth>} />
        <Route path="/rooms/:roomId/result" element={<RequireAuth><ResultPage /></RequireAuth>} />
        {/* TEMPORARY — RA_FALL QA. 로그인 없이 단독 테스트 가능. 검수 후 라우트 + import 삭제. */}
        <Route path="/test/ra-fall" element={<RaFallTestPage />} />
      </Routes>
    </WipeTransitionProvider>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  )
}

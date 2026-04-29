import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { WipeTransitionProvider } from './components/PageTransition'
import Toast from './components/Toast'
import { useUserStore } from './store/userStore'
import { useSocketLifecycle } from './hooks/useSocketLifecycle'
import LoginPage from './pages/LoginPage'
import RoomListPage from './pages/RoomListPage'
import WaitingRoomPage from './pages/WaitingRoomPage'
import GamePage from './pages/GamePage'
import ResultPage from './pages/ResultPage'

function RequireAuth({ children }: { children: React.ReactNode }) {
  const token = useUserStore((s) => s.token)
  const nickname = useUserStore((s) => s.nickname)
  // 닉네임 미입력 상태로 /rooms 링크 직접 진입하는 경로 차단.
  // token만 있고 nickname이 비어 있으면 LoginPage로 리다이렉트.
  if (!token || !nickname) return <Navigate to="/" replace />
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

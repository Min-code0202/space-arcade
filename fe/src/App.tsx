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
// TEMPORARY — SlotReveal 검증용. 확인 후 import + 라우트 삭제.
import SlotRevealTestPage from './pages/SlotRevealTestPage'

function RequireAuth({ children }: { children: React.ReactNode }) {
  const token = useUserStore((s) => s.token)
  if (!token) return <Navigate to="/" replace />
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
        {/* TEMPORARY — SlotReveal 검증용. 확인 후 두 라우트 + import 삭제. */}
        <Route path="/test/slot-reveal" element={<SlotRevealTestPage variant="default" />} />
        <Route path="/test/slot-reveal/nuki" element={<SlotRevealTestPage variant="nuki" />} />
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

import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { WipeTransitionProvider } from './components/PageTransition'
import LoginPage from './pages/LoginPage'
import RoomListPage from './pages/RoomListPage'
import WaitingRoomPage from './pages/WaitingRoomPage'
import GamePage from './pages/GamePage'
import ResultPage from './pages/ResultPage'

function AppRoutes() {
  return (
    <WipeTransitionProvider>
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/rooms" element={<RoomListPage />} />
        <Route path="/rooms/:roomId" element={<WaitingRoomPage />} />
        <Route path="/rooms/:roomId/game" element={<GamePage />} />
        <Route path="/rooms/:roomId/result" element={<ResultPage />} />
      </Routes>
    </WipeTransitionProvider>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}

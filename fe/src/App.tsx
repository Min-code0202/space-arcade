import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import LoginPage from './pages/LoginPage'
import RoomListPage from './pages/RoomListPage'
import WaitingRoomPage from './pages/WaitingRoomPage'
import GamePage from './pages/GamePage'
import ResultPage from './pages/ResultPage'
import PageTransition from './components/PageTransition'

function AnimatedRoutes() {
  const location = useLocation()

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<PageTransition><LoginPage /></PageTransition>} />
        <Route path="/rooms" element={<PageTransition><RoomListPage /></PageTransition>} />
        <Route path="/rooms/:roomId" element={<PageTransition><WaitingRoomPage /></PageTransition>} />
        <Route path="/rooms/:roomId/game" element={<PageTransition><GamePage /></PageTransition>} />
        <Route path="/rooms/:roomId/result" element={<PageTransition><ResultPage /></PageTransition>} />
      </Routes>
    </AnimatePresence>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AnimatedRoutes />
    </BrowserRouter>
  )
}

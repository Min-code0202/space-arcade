import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { tryEarlyBootSocket } from './lib/socketBoot'
import { installDevConsole } from './lib/devConsole'

// React 마운트 이전에 STOMP activate 시작 — 새로고침 시 ROOM_RESYNC 응답 지연
// (통상 4~7s) 중 React 부트/store hydrate 분량(~0.5~1.5s)을 단축. 진행 중 게임 URL이
// 아니거나 token이 없으면 no-op.
tryEarlyBootSocket()

// 브라우저 콘솔 `__dev.setGame(...)` 등 디버그 헬퍼 등록. BE 측 DEV_ENDPOINTS_ENABLED=true일 때만 실제 동작.
installDevConsole()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

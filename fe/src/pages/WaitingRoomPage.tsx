import { useEffect, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import SpaceBackground from '../components/SpaceBackground'
import { useUserStore } from '../store/userStore'
import { useRoomStore } from '../store/roomStore'
import { useSocketStore } from '../store/socketStore'
import { createSocketClient } from '../lib/socket'
import type { SocketEvent, EnterRoomPayload, Player } from '../types/game'

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

export default function WaitingRoomPage() {
  const { roomId } = useParams<{ roomId: string }>()
  const navigate = useNavigate()

  const token = useUserStore((s) => s.token)
  const nickname = useUserStore((s) => s.nickname)
  const { title, gameCount, isHost, setIsHost } = useRoomStore()
  const { setClient, setConnected, disconnect } = useSocketStore()

  const [players, setPlayers] = useState<Player[]>([])
  const [joined, setJoined] = useState(false)
  const navigatingToGame = useRef(false)

  const authHeader: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}

  // 방 입장 REST
  useEffect(() => {
    if (import.meta.env.DEV) { setJoined(true); return }
    if (!roomId || !token) return
    if (isHost) { setJoined(true); return }

    fetch(`${API_BASE}/api/v1/rooms/${roomId}`, {
      method: 'POST',
      headers: { ...authHeader },
      credentials: 'include',
    }).then((res) => {
      if (!res.ok && res.status !== 409) throw new Error()
      setJoined(true)
    }).catch(() => navigate('/rooms'))
  }, [roomId, token])

  // WebSocket 연결 및 구독
  useEffect(() => {
    if (import.meta.env.DEV) return  // DEV: 소켓 연결 스킵
    if (!joined || !token || !roomId) return

    const client = createSocketClient(token)
    setClient(client)

    client.onConnect = () => {
      setConnected(true)

      // 브로드캐스트 채널: START_GAME 등
      client.subscribe(`/topic/room/${roomId}`, (msg) => {
        const event = JSON.parse(msg.body) as SocketEvent
        if (event.type === 'START_GAME') {
          navigatingToGame.current = true
          navigate(`/rooms/${roomId}/game`)
        }
      })

      // 개인 채널: ENTER_ROOM (입장 시 방 상태 동기화)
      client.subscribe('/user/queue/private', (msg) => {
        const event = JSON.parse(msg.body) as SocketEvent<EnterRoomPayload>
        if (event.type === 'ENTER_ROOM') {
          setPlayers(event.payload.participants)
        }
      })
    }

    client.activate()

    return () => {
      if (!navigatingToGame.current) {
        client.deactivate()
        disconnect()
      }
    }
  }, [joined, token, roomId])

  const handleLeave = () => {
    const client = useSocketStore.getState().client
    if (client?.connected && roomId) {
      client.publish({
        destination: `/app/room/${roomId}/action`,
        body: JSON.stringify({ type: 'LEAVE_ROOM', payload: { roomId } }),
      })
    }
    disconnect()
    setIsHost(false)
    navigate('/rooms')
  }

  return (
    <div className="relative flex flex-col min-h-screen text-white">
      <SpaceBackground />

      <header className="relative z-10 flex items-center justify-between px-8 py-4 border-b border-white/10 bg-black/30 backdrop-blur-sm">
        <h1 className="text-2xl font-bold tracking-widest text-purple-300">우주오락실</h1>
        <span className="text-white/60 text-sm">{nickname}</span>
      </header>

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-8 py-10 gap-8">

        {/* 방 정보 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md bg-black/40 border border-white/10 rounded-2xl p-8 flex flex-col gap-6"
        >
          <div className="flex flex-col gap-1">
            <p className="text-white/40 text-xs tracking-widest uppercase">방 이름</p>
            <p className="text-xl font-bold">{title ?? '—'}</p>
          </div>

          <div className="flex gap-8">
            <div className="flex flex-col gap-1">
              <p className="text-white/40 text-xs tracking-widest uppercase">게임 수</p>
              <p className="text-lg font-semibold">{gameCount}개</p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-white/40 text-xs tracking-widest uppercase">참가 인원</p>
              <p className="text-lg font-semibold">{players.length} / 100명</p>
            </div>
          </div>

          {/* 참가자 목록 */}
          {players.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-white/40 text-xs tracking-widest uppercase">참가자</p>
              <div className="flex flex-wrap gap-2">
                {players.map((p) => (
                  <span
                    key={p.nickname}
                    className={`px-3 py-1 rounded-full text-sm border ${
                      p.nickname === nickname
                        ? 'border-purple-400 text-purple-300 bg-purple-600/20'
                        : 'border-white/20 text-white/60'
                    }`}
                  >
                    {p.nickname}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* 대기 상태 */}
          <div className="flex items-center gap-2 text-white/50 text-sm">
            <motion.span
              className="w-2 h-2 rounded-full bg-green-400 shrink-0"
              animate={{ opacity: [1, 0.2, 1] }}
              transition={{ duration: 1.4, repeat: Infinity }}
            />
            {isHost ? '방장으로 대기 중...' : '방장이 시작하기를 기다리는 중...'}
          </div>
        </motion.div>

        {/* 버튼 */}
        <div className="flex gap-3 w-full max-w-md">
          <button
            onClick={handleLeave}
            className="flex-1 py-3 rounded-xl border border-white/20 text-white/60 hover:text-white transition"
          >
            나가기
          </button>
          <AnimatePresence>
            {isHost && (
              <motion.button
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                disabled={players.length < 2}
                className="flex-1 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 font-bold transition"
              >
                게임 시작
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        {isHost && players.length < 2 && (
          <p className="text-white/30 text-sm">최소 2명이 필요합니다</p>
        )}

        {/* DEV 패널 */}
        {import.meta.env.DEV && (
          <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 bg-black/80 border border-white/20 rounded-xl p-4 text-xs">
            <p className="text-white/40 font-bold mb-1">DEV</p>
            <button
              onClick={() => setPlayers([
                { nickname: nickname ?? '나' },
                { nickname: '플레이어#1234' },
                { nickname: '우주인#9999' },
              ])}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 transition"
            >
              참가자 3명 추가
            </button>
            <button
              onClick={() => { navigatingToGame.current = true; navigate(`/rooms/${roomId}/game`) }}
              className="px-3 py-1.5 rounded-lg bg-purple-600/60 hover:bg-purple-500/60 text-white transition"
            >
              START_GAME 시뮬
            </button>
          </div>
        )}
      </main>
    </div>
  )
}

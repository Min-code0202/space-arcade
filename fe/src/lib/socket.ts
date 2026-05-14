import { Client } from '@stomp/stompjs'
import { useUserStore } from '../store/userStore'
import { reissueToken } from './auth'

const WS_URL = import.meta.env.VITE_WS_URL ?? 'ws://localhost:8080/ws-connect'

/**
 * STOMP 클라이언트 생성.
 *
 * [Token 처리 — 정적 → 동적]
 *   이전엔 createSocketClient(token) 시점의 token을 connectHeaders에 박아두고 재사용.
 *   문제: WS reconnect (네트워크 blip / 5s 후 재시도)가 옛 token으로 시도 → access token 만료된
 *   상태면 401 → STOMP CONNECT 거부 → 5s마다 같은 fail 무한 반복 → 사용자는 새로고침 필요.
 *   사용자가 많을수록 BE 응답 지연·세션 부담으로 reconnect 빈도가 올라가 이 증상이 두드러짐.
 *
 *   해결: beforeConnect 훅에서 매 connect 시도 직전에 useUserStore에서 최신 token 읽고 헤더 갱신.
 *         HTTP api()의 401 reissue 흐름이 token을 store에 갱신해두면 WS도 자동으로 새 token 사용.
 *
 * [STOMP 에러 시 reissue 시도]
 *   onStompError가 401성 ERROR frame 수신하면 reissueToken() 후 store 갱신 → 다음 reconnect
 *   주기에 새 token으로 재시도. 실패 (refresh도 만료) 시 store.clear()로 LoginPage 유도.
 */
export function createSocketClient(initialToken: string): Client {
  // 초기 토큰을 store에 반영해 beforeConnect가 항상 최신 값을 읽게 함.
  // (이미 store에 같은 값이면 setUser는 idempotent)
  const userStore = useUserStore.getState()
  if (userStore.token !== initialToken && userStore.nickname) {
    userStore.setUser(userStore.nickname, initialToken)
  }

  const client = new Client({
    brokerURL: WS_URL,
    reconnectDelay: 5000,
    // beforeConnect는 초기 connect + 모든 reconnect 직전에 실행됨.
    // 매번 store에서 최신 token을 읽어 connectHeaders에 새로 박는다.
    beforeConnect: async () => {
      const token = useUserStore.getState().token
      if (token) {
        client.connectHeaders = { Authorization: `Bearer ${token}` }
      } else {
        // token 없으면 connect 시도 자체 중단 — beforeConnect는 reject 시 connect skip.
        throw new Error('no token')
      }
    },
    onStompError: (frame) => {
      // BE WebSocketErrorHandler가 STOMP ERROR frame으로 보내는 메시지에 401성 코드가 있으면
      // reissue 시도. 성공하면 다음 reconnectDelay에 새 token으로 자동 재시도.
      const code = frame.headers?.['code'] ?? ''
      const message = frame.body ?? ''
      const looksLikeAuthError =
        code.includes('AUTH') ||
        code.includes('UNAUTHORIZED') ||
        code === '401' ||
        /unauthor|expired|jwt|token/i.test(message)
      if (!looksLikeAuthError) return
      void reissueToken().then((newToken) => {
        if (!newToken) {
          // refresh도 만료 — 로그아웃 (RequireAuth가 LoginPage로 리다이렉트)
          useUserStore.getState().clear()
          return
        }
        const { nickname, setUser } = useUserStore.getState()
        if (nickname) setUser(nickname, newToken)
        // reconnectDelay(5s) 후 beforeConnect가 새 token을 자동 사용.
      })
    },
  })

  return client
}

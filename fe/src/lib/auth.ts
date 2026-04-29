import { useUserStore } from '../store/userStore'

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

/**
 * 리프레시 토큰(HTTP-only 쿠키)으로 액세스 토큰 재발급.
 *
 * [흐름]
 *   POST /api/v1/auth/reissue (with refresh cookie)
 *     → 성공: Authorization 헤더의 새 access token 반환
 *     → 실패(쿠키 없음/만료): null 반환
 *
 * 네트워크 오류 등 throw 가능성도 try/catch로 흡수해 항상 string|null 반환.
 */
export async function reissueToken(): Promise<string | null> {
  try {
    const res = await fetch(`${API_BASE}/api/v1/auth/reissue`, {
      method: 'POST',
      credentials: 'include',
    })
    if (!res.ok) return null
    return res.headers.get('Authorization')?.replace('Bearer ', '') ?? null
  } catch {
    return null
  }
}

/**
 * 인증 fetch 래퍼.
 *
 * [동작]
 *   1. userStore의 access token을 Authorization Bearer로 자동 부착
 *   2. credentials: 'include'로 refresh 쿠키 항상 동봉 (reissue 시 사용)
 *   3. 응답 status가 401이면:
 *      a. /auth/reissue 호출 → 새 access token
 *      b. 성공: store 갱신 + 새 토큰으로 원 요청 1회 재시도 → 정상 응답 반환
 *      c. 실패(refresh도 만료): store clear → 원 401 그대로 반환 (RequireAuth가 LoginPage로 리다이렉트)
 *
 * [사용]
 *   기존 fetch + Bearer 헤더 수동 부착 패턴을 모두 이 함수로 교체.
 *   기존 init.headers의 Content-Type 등은 그대로 유지됨.
 */
export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const buildInit = (token: string | null): RequestInit => ({
    ...init,
    credentials: 'include',
    headers: {
      ...(init.headers as Record<string, string> | undefined),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })

  // 1차 시도
  const initialToken = useUserStore.getState().token
  const firstRes = await fetch(input, buildInit(initialToken))
  if (firstRes.status !== 401) return firstRes

  // 401 → reissue 시도
  const newToken = await reissueToken()
  if (!newToken) {
    // refresh 쿠키 만료/없음 — 로그아웃 처리
    useUserStore.getState().clear()
    return firstRes
  }

  // 새 토큰 저장 + 원 요청 재시도
  const nickname = useUserStore.getState().nickname
  if (nickname) {
    useUserStore.getState().setUser(nickname, newToken)
  }
  return fetch(input, buildInit(newToken))
}

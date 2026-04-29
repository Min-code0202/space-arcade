// 공통 fetch 래퍼: base URL + auth header + 에러 통일 + 401 자동 reissue.
// 페이지/스토어 어디서나 import 해서 쓸 수 있도록 store 의존성 없이 token을 인자로 받는 함수와,
// 자동으로 useUserStore에서 token을 꺼내쓰는 편의 함수 둘 다 노출.
import { useUserStore } from '../../store/userStore'
import { reissueToken } from '../auth'

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

export class ApiError extends Error {
  status: number
  code?: string
  body?: unknown
  constructor(status: number, message: string, code?: string, body?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.body = body
  }
}

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  auth?: boolean   // true면 useUserStore의 token을 Authorization 헤더로 첨부 (기본 true)
}

// 백엔드 SuccessResponse<T> 표준 envelope: { code, message, data }
interface SuccessEnvelope<T> {
  code?: string
  message?: string
  data: T
}

/**
 * 한 번 fetch + 응답 파싱 후 ApiError(파싱된 본문 포함) 또는 data 반환.
 * 401 reissue 재시도는 호출부(api 함수)에서 status 보고 결정.
 */
async function executeOnce(
  path: string,
  method: string,
  body: unknown,
  authHeader: Record<string, string>,
): Promise<{ res: Response; parsed: unknown }> {
  const headers: Record<string, string> = { ...authHeader }
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    credentials: 'include',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  // 본문 파싱 시도 (실패해도 throw하지 않고 메시지만 fallback)
  let parsed: unknown = null
  try { parsed = await res.json() } catch { /* no body / non-JSON */ }

  return { res, parsed }
}

function unwrap<T>(parsed: unknown): T {
  // SuccessResponse<T> envelope이면 data만 반환, 아니면 그대로
  if (parsed && typeof parsed === 'object' && 'data' in parsed) {
    return (parsed as SuccessEnvelope<T>).data
  }
  return parsed as T
}

export async function api<T = unknown>(path: string, opts: ApiOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true } = opts

  const initialAuth: Record<string, string> = {}
  if (auth) {
    const token = useUserStore.getState().token
    if (token) initialAuth['Authorization'] = `Bearer ${token}`
  }

  // 1차 시도
  const { res, parsed } = await executeOnce(path, method, body, initialAuth)

  // 401 + auth 모드면 reissue 시도 후 1회 재시도
  if (res.status === 401 && auth) {
    const newToken = await reissueToken()
    if (newToken) {
      const { nickname, setUser } = useUserStore.getState()
      if (nickname) setUser(nickname, newToken)
      const retry = await executeOnce(path, method, body, {
        Authorization: `Bearer ${newToken}`,
      })
      if (!retry.res.ok) {
        const errBody = retry.parsed as { code?: string; message?: string } | null
        throw new ApiError(
          retry.res.status,
          errBody?.message ?? `HTTP ${retry.res.status}`,
          errBody?.code,
          retry.parsed,
        )
      }
      return unwrap<T>(retry.parsed)
    }
    // refresh도 만료/없음 → 로그아웃 (RequireAuth가 LoginPage로 리다이렉트)
    useUserStore.getState().clear()
  }

  if (!res.ok) {
    const errBody = parsed as { code?: string; message?: string } | null
    throw new ApiError(
      res.status,
      errBody?.message ?? `HTTP ${res.status}`,
      errBody?.code,
      parsed,
    )
  }

  return unwrap<T>(parsed)
}

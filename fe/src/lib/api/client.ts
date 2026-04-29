// 공통 fetch 래퍼: base URL + auth header + 에러 통일.
// 페이지/스토어 어디서나 import 해서 쓸 수 있도록 store 의존성 없이 token을 인자로 받는 함수와,
// 자동으로 useUserStore에서 token을 꺼내쓰는 편의 함수 둘 다 노출.
import { useUserStore } from '../../store/userStore'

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

export async function api<T = unknown>(path: string, opts: ApiOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true } = opts
  const headers: Record<string, string> = {}

  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth) {
    const token = useUserStore.getState().token
    if (token) headers['Authorization'] = `Bearer ${token}`
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    credentials: 'include',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  // 본문 파싱 시도 (실패해도 throw하지 않고 메시지만 fallback)
  let parsed: unknown = null
  try { parsed = await res.json() } catch { /* no body / non-JSON */ }

  if (!res.ok) {
    const errBody = parsed as { code?: string; message?: string } | null
    throw new ApiError(
      res.status,
      errBody?.message ?? `HTTP ${res.status}`,
      errBody?.code,
      parsed,
    )
  }

  // SuccessResponse<T> envelope이면 data만 반환, 아니면 그대로
  if (parsed && typeof parsed === 'object' && 'data' in parsed) {
    return (parsed as SuccessEnvelope<T>).data
  }
  return parsed as T
}

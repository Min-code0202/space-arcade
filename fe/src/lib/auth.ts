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
 *
 * [실제 사용]
 *   lib/api/client.ts의 api()가 401 응답 시 자동 호출.
 *   컴포넌트가 직접 호출할 일은 거의 없음.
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

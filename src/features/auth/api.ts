// 로그인 상태 조회, 가입, 로그아웃(backend#26 docs/google-login.md). 로그인 시작은 페이지를 옮기는 링크라 여기에 없다
import { readApiResponse } from '../../shared/api/response'
import { signupBody, type SignupDraft } from './signup'

export type Profile = { nickname: string; style: string; interests: string[] }

export type Me = {
  userId: number
  /** 가입 전 서버가 제시한 약관 버전. 누락된 경우 동의를 받지 않는다. */
  termsVersion?: string
  registered: boolean
  nextStep: 'AGREEMENTS' | 'STOCK'
  kisConnected: boolean
  orderLocked: boolean
  /** 바꾸는 요청의 X-CSRF-TOKEN에 넣는다. 저장하지 않고 메모리에만 둔다 */
  csrfToken: string
  profile: Profile | null
}

/** 서버가 알려 준 상태. offline은 알 수 없음(서버가 꺼졌거나 로그인 기능이 없음) */
export type Login = { status: 'guest' } | { status: 'pending' | 'member'; me: Me } | { status: 'offline' }

export async function checkLogin(): Promise<Login> {
  try {
    const response = await fetch('/api/auth/me', { signal: AbortSignal.timeout(5000) })
    if (response.status === 401) return { status: 'guest' }
    const result = await readApiResponse<Me>(response)
    const me = result.ok ? result.data : undefined
    if (typeof me?.registered !== 'boolean' || typeof me.csrfToken !== 'string') return { status: 'offline' }
    return { status: me.registered ? 'member' : 'pending', me }
  } catch {
    return { status: 'offline' }
  }
}

/** 바꾸는 요청을 보내고 HTTP 상태를 돌려준다. 답이 없으면 0 */
async function post(path: string, csrfToken: string, body?: unknown): Promise<number> {
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'X-CSRF-TOKEN': csrfToken, ...(body !== undefined && { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    })
    return response.status
  } catch {
    return 0
  }
}

export const postSignup = (draft: SignupDraft, csrfToken: string) => post('/api/auth/signup', csrfToken, signupBody(draft))

export const postLogout = (csrfToken: string) => post('/api/auth/logout', csrfToken)

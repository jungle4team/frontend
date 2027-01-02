// 지금 로그인 상태. CSRF 토큰이 함께 있어 메모리에만 두고, 새로 열면 서버에 다시 묻는다
import { useSyncExternalStore } from 'react'
import { checkLogin, postLogout, postSignup, type Login } from './api'
import { clearDraft, hasRequired, TERMS_CHANGED, termsVersionOf, type SignupDraft } from './signup'

export type Session = { status: 'checking' } | Login

let current: Session = { status: 'checking' }
const listeners = new Set<() => void>()

function set(next: Session) {
  current = next
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const useSession = () => useSyncExternalStore(subscribe, () => current, () => current)
export const currentSession = () => current

/** 다음 화면이 그려지기 전에 회원별로 보관한 값을 전환한다. */
export function onMemberChange(notify: (userId: number | undefined) => void) {
  const update = () => notify(current.status === 'member' ? current.me.userId : undefined)
  update()
  return subscribe(update)
}
export const isCurrentMember = (id: number) => current.status === 'member' && current.me.userId === id

/** 서버에 다시 묻는다. 한번 알게 된 상태는 서버가 답하지 못해도 그대로 둔다 */
export async function refreshSession(): Promise<Session> {
  const next = await checkLogin()
  if (next.status !== 'offline' || current.status === 'checking') set(next)
  return current
}

const SIGNUP_ERRORS: Record<number, string> = {
  204: '저장한 것을 확인하지 못했어요. 다시 눌러 주세요.',
  400: '입력한 내용을 확인해 주세요.',
  403: '로그인 정보가 바뀌었어요. 다시 눌러 주세요.',
}

/** 가입을 저장한다. 됐으면 빈 글, 못 했으면 화면에 보일 말 */
export async function signUp(draft: SignupDraft, owner?: number): Promise<string> {
  if (current.status !== 'pending') return '서버에 연결할 수 없어 저장하지 못했어요.'
  const { userId, csrfToken } = current.me
  if (owner !== undefined && owner !== userId) return SIGNUP_ERRORS[403]
  const version = termsVersionOf(current.me.termsVersion)
  if (!version || draft.termsVersion !== version || !hasRequired(draft.agreed)) return TERMS_CHANGED
  const status = await postSignup(draft, csrfToken)
  if (current.status !== 'pending' || current.me.userId !== userId) return ''
  // 세션이 끝났다. 토큰을 버리고 다시 로그인한다
  if (status === 401) {
    set({ status: 'guest' })
    return ''
  }
  // 새 CSRF 토큰과 프로필은 다시 물어서 받는다. 답이 불확실할 때도 상태부터 본다
  const next = await refreshSession()
  if (next.status === 'member' && next.me.userId === userId) clearDraft(userId)
  if (next.status !== 'pending' || next.me.userId !== userId) return ''
  if (termsVersionOf(next.me.termsVersion) !== version) return TERMS_CHANGED
  return SIGNUP_ERRORS[status] ?? '저장하지 못했어요. 다시 눌러 주세요.'
}

/** 로그아웃. 끝나면 이 창을 비우고 처음부터 다시 연다. 못 했으면 화면에 보일 말을 돌려준다 */
export async function logOut(): Promise<string> {
  if (current.status !== 'pending' && current.status !== 'member') return ''
  const status = await postLogout(current.me.csrfToken)
  // 204는 로그아웃, 401은 이미 끝난 세션
  if (status !== 204 && status !== 401) {
    // 토큰이 바뀌었으면 새로 받아 둔다
    if (status === 403) await refreshSession()
    return '로그아웃하지 못했어요. 다시 눌러 주세요.'
  }
  set({ status: 'guest' })
  // 앞 사람의 값(이번 창의 주문 목록, 가입하던 값)이 남지 않게 지우고 새로 연다
  sessionStorage.clear()
  location.replace('#login')
  location.reload()
  return ''
}

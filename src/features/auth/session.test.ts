import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { checkLogin, type Me } from './api'
import { logOut, refreshSession, signUp } from './session'
import { agreeAll, EMPTY_DRAFT } from './signup'

// backend#26 docs/google-login.md의 응답 모양
const pending: Me = {
  userId: 42,
  termsVersion: 'release-2027.1',
  registered: false,
  nextStep: 'AGREEMENTS',
  kisConnected: false,
  orderLocked: true,
  csrfToken: 'token-1',
  profile: null,
}
const member: Me = {
  ...pending,
  registered: true,
  nextStep: 'STOCK',
  csrfToken: 'token-2',
  profile: { nickname: '제이', style: '스윙', interests: ['AI', '금융'] },
}
const draft = { ...EMPTY_DRAFT, termsVersion: 'release-2027.1', step: 'profile' as const, agreed: agreeAll(true), nickname: '제이', style: '스윙' }

const me = (data: Me) => Response.json({ data })
const refused = (status: number, code: string) => Response.json({ status, code, message: '' }, { status })
const empty = (status: number) => new Response(null, { status })

/** 차례대로 답하는 가짜 fetch. Error를 넣으면 연결이 끊긴 것이다 */
function replies(...list: (Response | Error)[]) {
  const fake = vi.fn(async (_path: string, _init?: RequestInit) => {
    const next = list.shift()
    if (!next) throw new Error('예상하지 못한 요청')
    if (next instanceof Error) throw next
    return next
  })
  vi.stubGlobal('fetch', fake)
  return fake
}
const calls = (fake: ReturnType<typeof replies>) => fake.mock.calls.map(([path, init]) => [path, init?.method ?? 'GET'])
const token = (init?: RequestInit) => new Headers(init?.headers).get('X-CSRF-TOKEN')

const browser = { clear: vi.fn(), removeItem: vi.fn(), replace: vi.fn(), reload: vi.fn() }

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('sessionStorage', browser)
  vi.stubGlobal('location', browser)
})
afterEach(() => vi.unstubAllGlobals())

it('내 상태의 답으로 로그인, 가입 대기, 회원을 가른다', async () => {
  replies(refused(401, 'UNAUTHORIZED'), me(pending), me(member))
  expect(await checkLogin()).toEqual({ status: 'guest' })
  expect(await checkLogin()).toEqual({ status: 'pending', me: pending })
  expect(await checkLogin()).toEqual({ status: 'member', me: member })
})

it('서버가 꺼졌거나 로그인 기능이 없으면 알 수 없음이다', async () => {
  const answers = [empty(502), refused(404, 'NOT_FOUND'), new Response('<!doctype html>'), Response.json({ data: { status: 'ok' } }), new TypeError()]
  for (const answer of answers) {
    replies(answer)
    expect(await checkLogin()).toEqual({ status: 'offline' })
  }
})

it('한번 알게 된 상태는 서버가 잠깐 답을 못 해도 그대로다', async () => {
  replies(me(member), empty(502))
  await refreshSession()
  expect(await refreshSession()).toMatchObject({ status: 'member' })
})

it('가입은 CSRF 토큰과 함께 보내고, 저장되면 상태를 다시 읽는다', async () => {
  const fake = replies(me(pending), empty(204), me(member))
  await refreshSession()
  expect(await signUp(draft)).toBe('')
  expect(calls(fake)).toEqual([
    ['/api/auth/me', 'GET'],
    ['/api/auth/signup', 'POST'],
    ['/api/auth/me', 'GET'],
  ])
  expect(token(fake.mock.calls[1][1])).toBe('token-1')
  expect(JSON.parse(String(fake.mock.calls[1][1]?.body)).termsVersion).toBe(pending.termsVersion)
  expect(browser.removeItem).toHaveBeenCalledWith('jay.signup.42')
})

it('400 이후 판이 바뀌면 동의를 갱신하기 전에 다시 보내지 않는다', async () => {
  const changed = { ...pending, termsVersion: 'release-2027.2', csrfToken: 'token-new' }
  const fake = replies(me(pending), refused(400, 'BAD_REQUEST'), me(changed), empty(204), me(member))
  await refreshSession()
  expect(await signUp(draft, 42)).toContain('다시 동의')
  expect(await signUp(draft, 42)).toContain('다시 동의')
  expect(await signUp({ ...draft, termsVersion: changed.termsVersion, agreed: {} }, 42)).toContain('다시 동의')
  expect(fake).toHaveBeenCalledTimes(3)
  expect(await signUp({ ...draft, termsVersion: changed.termsVersion }, 42)).toBe('')
  expect(token(fake.mock.calls[3][1])).toBe('token-new')
  expect(JSON.parse(String(fake.mock.calls[3][1]?.body)).termsVersion).toBe(changed.termsVersion)
})

it('약관 판이 빠졌거나 회원이 바뀌면 가입 POST를 보내지 않는다', async () => {
  const fake = replies(me({ ...pending, termsVersion: undefined }), me(pending))
  await refreshSession()
  expect(await signUp(draft)).toBeTruthy()
  await refreshSession()
  expect(await signUp(draft, 43)).toBeTruthy()
  expect(fake).toHaveBeenCalledTimes(2)
})

it('저장하지 못하면 까닭을 알려 주고 가입하던 값을 남긴다', async () => {
  for (const [status, message] of [
    [400, '입력한 내용'],
    [403, '로그인 정보가 바뀌었어요'],
    [500, '저장하지 못했어요'],
  ] as const) {
    replies(me(pending), empty(status), me(pending))
    await refreshSession()
    expect(await signUp(draft)).toContain(message)
  }
  // 답이 아예 없어도 가입 화면에 남는다
  replies(me(pending), new TypeError(), new TypeError())
  await refreshSession()
  expect(await signUp(draft)).toContain('저장하지 못했어요')
  expect(browser.removeItem).not.toHaveBeenCalled()
})

it('이미 가입했으면 넘어가고, 세션이 끝났으면 다시 묻지 않고 로그인으로 간다', async () => {
  replies(me(pending), refused(409, 'CONFLICT'), me(member))
  await refreshSession()
  expect(await signUp(draft)).toBe('')

  const fake = replies(me(pending), refused(401, 'UNAUTHORIZED'))
  await refreshSession()
  expect(await signUp(draft)).toBe('')
  expect(fake).toHaveBeenCalledTimes(2)
})

it('로그아웃은 CSRF 토큰과 함께 보내고, 이 창을 비우고 새로 연다', async () => {
  for (const status of [204, 401]) {
    vi.clearAllMocks()
    const fake = replies(me(member), empty(status))
    await refreshSession()
    expect(await logOut()).toBe('')
    expect(calls(fake)[1]).toEqual(['/api/auth/logout', 'POST'])
    expect(token(fake.mock.calls[1][1])).toBe('token-2')
    expect(browser.clear).toHaveBeenCalled()
    expect(browser.replace).toHaveBeenCalledWith('#login')
    expect(browser.reload).toHaveBeenCalled()
  }
})

it('로그아웃하지 못하면 그대로 두고, 토큰이 틀렸으면 새로 받아 다시 시도할 수 있다', async () => {
  const fake = replies(me(member), refused(403, 'CSRF_INVALID'), me({ ...member, csrfToken: 'token-3' }), empty(204))
  await refreshSession()
  expect(await logOut()).toContain('로그아웃하지 못했어요')
  expect(browser.reload).not.toHaveBeenCalled()
  expect(await logOut()).toBe('')
  expect(token(fake.mock.calls[3][1])).toBe('token-3')
})

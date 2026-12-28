import { afterEach, describe, expect, it, vi } from 'vitest'
import { accountErrorText, fetchAccount, fetchAccountOf, holdingsOf } from './live'
import { balance, todayOrders } from './mock'

type Reply = [status: number, body: unknown]

function serve(replies: Record<string, Reply>) {
  const fetch = vi.fn(async (path: string, init?: RequestInit) => {
    void init
    const [status, body] = replies[path] ?? [404, { code: 'NOT_FOUND', message: '-' }]
    return new Response(JSON.stringify(body), { status })
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

const LINKED: Reply = [200, { data: [{ accountId: 42, broker: 'KIS', environment: 'REAL', status: 'CONNECTED' }] }]
const BALANCE: Reply = [200, { data: balance() }]
const ORDERS: Reply = [200, { data: { history: { date: '2026-12-24', orders: todayOrders() } } }]
const error = (status: number, code: string): Reply => [status, { status, code, message: '-' }]

afterEach(() => vi.unstubAllGlobals())

describe('fetchAccount', () => {
  it('잔고와 오늘 주문을 읽기만 한다', async () => {
    const fetch = serve({ '/api/accounts': LINKED, '/api/accounts/42/balance': BALANCE, '/api/accounts/42/orders/today': ORDERS })
    const result = await fetchAccount()
    expect(result).toEqual({ kind: 'live', balance: balance(), orders: todayOrders() })
    expect(fetch.mock.calls.map(([, init]) => init?.method ?? 'GET')).toEqual(['GET', 'GET', 'GET'])
  })

  it('연결한 계좌가 없으면 잔고를 부르지 않는다', async () => {
    const fetch = serve({ '/api/accounts': [200, { data: [] }] })
    expect(await fetchAccount()).toEqual({ kind: 'unlinked' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('오늘 주문만 실패하면 잔고는 보여 준다', async () => {
    serve({ '/api/accounts': LINKED, '/api/accounts/42/balance': BALANCE, '/api/accounts/42/orders/today': error(502, 'BAD_GATEWAY') })
    expect(await fetchAccount()).toMatchObject({ kind: 'live', orders: null })
  })

  it('오늘 주문만 401이어도 로그인이 끝난 것으로 본다', async () => {
    serve({ '/api/accounts': LINKED, '/api/accounts/42/balance': BALANCE, '/api/accounts/42/orders/today': error(401, 'UNAUTHORIZED') })
    expect(await fetchAccount()).toBe('signed-out')
  })

  it('잔고가 실패하면 예시 값 대신 까닭을 돌려준다', async () => {
    serve({ '/api/accounts': LINKED, '/api/accounts/42/balance': error(403, 'KIS_AUTH_FAILED') })
    expect(await fetchAccount()).toEqual({ kind: 'failed', text: accountErrorText({ status: 403, code: 'KIS_AUTH_FAILED', message: '-' }) })
  })

  it('잔고 모양이 아니면 실패로 본다', async () => {
    serve({ '/api/accounts': LINKED, '/api/accounts/42/balance': [200, { data: {} }] })
    expect(await fetchAccount()).toMatchObject({ kind: 'failed' })
  })

  it('로그인이 끝났으면 알려 준다', async () => {
    serve({ '/api/accounts': error(401, 'UNAUTHORIZED') })
    expect(await fetchAccount()).toBe('signed-out')
  })
})

describe('fetchAccountOf', () => {
  const me = (userId: number): Reply => [200, { data: { userId, registered: true, csrfToken: 't' } }]
  const all = { '/api/accounts': LINKED, '/api/accounts/42/balance': BALANCE, '/api/accounts/42/orders/today': ORDERS }

  it('지금 로그인한 사람이 같으면 값을 준다', async () => {
    serve({ ...all, '/api/auth/me': me(1) })
    expect(await fetchAccountOf(1)).toMatchObject({ kind: 'live' })
  })

  it('다른 탭에서 계정이 바뀌었으면 받은 값을 버린다', async () => {
    serve({ ...all, '/api/auth/me': me(2) })
    expect(await fetchAccountOf(1)).toBe('changed')
    serve({ ...all, '/api/auth/me': error(401, 'UNAUTHORIZED') })
    expect(await fetchAccountOf(1)).toBe('changed')
  })

  it('누구 것인지 확인하지 못하면 값을 보이지 않는다', async () => {
    serve({ ...all, '/api/auth/me': error(502, 'BAD_GATEWAY') })
    expect(await fetchAccountOf(1)).toMatchObject({ kind: 'failed' })
  })
})

describe('holdingsOf', () => {
  it('실제 계좌를 모를 때는 예시 종목을 넣지 않는다', () => {
    expect(holdingsOf({ kind: 'sample' }).length).toBeGreaterThan(0)
    for (const account of [{ kind: 'loading' }, { kind: 'unlinked' }, { kind: 'failed', text: '-' }] as const) expect(holdingsOf(account)).toEqual([])
    expect(holdingsOf({ kind: 'live', balance: { ...balance(), holdings: [] }, orders: [] })).toEqual([])
  })
})

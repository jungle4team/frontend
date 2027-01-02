import { afterEach, describe, expect, it, vi } from 'vitest'
import { accountErrorText, accountNote, fetchAccount, fetchAccountOf, holdingsOf } from './live'
import { balance, todayOrders } from './testData'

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
    expect(result).toEqual({ kind: 'live', accountId: 42, balance: balance(), orders: todayOrders() })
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

  it('잔고가 실패하면 까닭을 돌려준다', async () => {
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

  it('이미 다른 사람이면 계좌를 읽지 않는다', async () => {
    const fetch = serve({ ...all, '/api/auth/me': me(2) })
    await fetchAccountOf(1)
    expect(fetch.mock.calls.map(([path]) => path)).toEqual(['/api/auth/me'])
  })

  /** 계좌 요청 도중에 다른 탭에서 로그인이 바뀌는 서버. 쿠키처럼 지금 세션의 값을 돌려준다 */
  function switching(flips: number) {
    let session = { userId: 1, token: 'a0' }
    let left = flips
    const reply = (data: unknown) => new Response(JSON.stringify({ data }))
    const fetch = vi.fn(async (path: string) => {
      if (path === '/api/auth/me') return reply({ userId: session.userId, registered: true, csrfToken: session.token })
      if (path === '/api/accounts') {
        // B로 로그인한 뒤에 계좌 목록이 나간다
        if (left > 0) session = { userId: 2, token: `b${left}` }
        return reply([{ accountId: session.userId * 10 }])
      }
      if (path.endsWith('/balance')) {
        const answer = reply({ ...balance(), totalAssetsKrw: path.includes('/20/') ? 222 : 111 })
        // 늦은 답이 오기 전에 A로 다시 로그인한다. 같은 사람이어도 새 세션이다
        if (left > 0) session = { userId: 1, token: `a${left--}` }
        return answer
      }
      return reply({ history: { orders: [] } })
    })
    vi.stubGlobal('fetch', fetch)
    return fetch
  }

  it('읽는 동안 A에서 B로 갔다가 A로 돌아오면 B의 값을 버리고 다시 읽는다', async () => {
    switching(1)
    expect(await fetchAccountOf(1)).toMatchObject({ kind: 'live', accountId: 10, balance: { totalAssetsKrw: 111 } })
  })

  it('다시 읽을 때도 바뀌면 아무 값도 주지 않는다', async () => {
    switching(2)
    expect(await fetchAccountOf(1)).toBe('changed')
  })

  it('누구 것인지 확인하지 못하면 값을 보이지 않는다', async () => {
    serve({ ...all, '/api/auth/me': error(502, 'BAD_GATEWAY') })
    expect(await fetchAccountOf(1)).toMatchObject({ kind: 'failed' })
  })
})

describe('holdingsOf', () => {
  it('계좌를 모를 때는 비우고 까닭을 적는다', () => {
    for (const account of [{ kind: 'none' }, { kind: 'loading' }, { kind: 'unlinked' }, { kind: 'failed', text: '-' }] as const) {
      expect(holdingsOf(account)).toEqual([])
      expect(accountNote(account)).toBeTruthy()
    }
    expect(holdingsOf({ kind: 'live', accountId: 7, balance: { ...balance(), holdings: [] }, orders: [] })).toEqual([])
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readStatus } from './target'
import { reloadAccount } from '../account/live'
import { currentNotices, loadOlder, markRead, noticeText, parseNotice, waitingSymbols, watchNotices, type Stream } from './notices'
import { applyLookup, canCancel, currentOrders, noteFill, removeOrder, saveOrder, settleSubmit, statusText, type Tracked } from './tracked'
import type { OrderState, OrderView } from './types'

const refresh = vi.hoisted(() => vi.fn())
vi.mock('../auth/session', () => ({ currentSession: () => ({ status: 'member', me: { userId: 1, csrfToken: 'token-1' } }), refreshSession: refresh }))
vi.mock('../account/live', () => ({ reloadAccount: vi.fn() }))

const BASE = '/api/accounts/7/live-notifications'
const notice = (id: number, over: object = {}) => ({ id, orderId: 'o-1', symbol: '005930', kind: 'FILL', cumulative: 1, createdAt: '2026-12-24T01:00:02Z', readAt: null, ...over })

const review = (state: OrderState = 'OPEN') => ({
  review: {
    id: 'o-1',
    accountId: 7,
    terms: { clientOrderId: 'c-1', tradingDay: '2026-12-29', kind: 'LIMIT', symbol: '005930', side: 'BUY', quantity: 5, limitPrice: 70_000, originalClientOrderId: null },
    riskPrice: 70_000,
    expiresAt: '2030-01-01T00:00:00Z',
    estimatedPrice: 70_000,
    expectedAmount: 350_000,
    projectedWeightPercent: 10,
  },
  state,
})

const tracked = (state: OrderState = 'OPEN'): Tracked => {
  const live = review().review as NonNullable<OrderView['live']>
  return {
    name: '삼성전자',
    check: 'ok',
    view: { id: 'o-1', terms: { clientOrderId: 'c-1', symbol: '005930', side: 'BUY', quantity: 5, limitPrice: 70_000 }, expiresAt: live.expiresAt, state, cancelPending: false, filledQuantity: 0, remainingQuantity: 5, live },
  }
}

/** 알림 서버 흉내 */
function fakeServer(options: { list?: object[]; status?: number; state?: OrderState } = {}) {
  const calls: { url: string; method: string; headers: Record<string, string> }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? 'GET', headers: (init?.headers ?? {}) as Record<string, string> })
      if (url.startsWith(`${BASE}?before=`)) return new Response(JSON.stringify({ data: [notice(1)] }))
      if (url === BASE) {
        return options.status
          ? new Response(JSON.stringify({ status: options.status, code: 'X', message: '' }), { status: options.status })
          : new Response(JSON.stringify({ data: options.list ?? [] }))
      }
      if (url.endsWith('/read')) return new Response(null, { status: 204 })
      return new Response(JSON.stringify({ data: review(options.state ?? 'PARTIALLY_FILLED') }))
    }),
  )
  return calls
}

function streams() {
  const made: (Stream & { url: string; closed: boolean; push: (value: object) => void })[] = []
  const open = (url: string) => {
    let listener: (event: { data: string }) => void = () => {}
    const stream = {
      url,
      closed: false,
      readyState: 1,
      onopen: null as (() => void) | null,
      onerror: null as (() => void) | null,
      addEventListener: (_: string, next: typeof listener) => {
        listener = next
      },
      close() {
        stream.closed = true
      },
      push: (value: object) => listener({ data: JSON.stringify(value) }),
    }
    made.push(stream)
    return stream as Stream
  }
  return { made, open }
}

const settle = () => vi.advanceTimersByTimeAsync(0)
let stop = () => {}

beforeEach(() => {
  vi.useFakeTimers()
  vi.mocked(reloadAccount).mockClear()
  refresh.mockClear()
})

afterEach(() => {
  stop()
  currentOrders().forEach((order) => removeOrder(order.view.id))
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('체결·거부 알림', () => {
  it.each(['계좌 해제', '로그아웃'])('READY → DISABLED에서는 같은 스트림을 유지하고 %s 시 닫는다', async (end) => {
    fakeServer()
    const source = streams()
    const ready = { mode: 'LIVE', accountId: 7, accountConnected: true, orderEnabled: true, orderLocked: false, reason: 'READY' }
    const live = readStatus({ ok: true, data: ready })
    const disabled = readStatus({ ok: true, data: { ...ready, mode: 'DISABLED', orderEnabled: false, reason: 'LIVE_DISABLED' } })
    const closed = end === '계좌 해제'
      ? readStatus({ ok: true, data: { ...ready, mode: 'DISABLED', accountConnected: false } })
      : readStatus({ ok: false, error: { status: 401, code: 'UNAUTHORIZED', message: '' } })
    let id: number | undefined
    for (const target of [live, disabled, closed]) {
      if (target.accountId !== id) {
        if (id !== undefined) stop()
        id = target.accountId
        if (id !== undefined) stop = watchNotices(id, source.open)
      }
      await settle()
      expect(source.made).toHaveLength(1)
      expect(source.made[0].closed).toBe(target === closed)
    }
    expect(currentNotices().list).toEqual([])
  })

  it('목록의 마지막 번호 뒤부터 듣고, 빈 목록이면 0부터다', async () => {
    fakeServer({ list: [notice(12), notice(9)] })
    const first = streams()
    stop = watchNotices(7, first.open)
    await settle()
    expect(first.made[0].url).toBe(`${BASE}/stream?after=12`)
    expect(currentNotices().list.map((item) => item.id)).toEqual([12, 9])
    stop()
    expect(first.made[0].closed).toBe(true)
    expect(currentNotices()).toEqual({ accountId: undefined, list: [], more: false })

    fakeServer()
    const second = streams()
    stop = watchNotices(7, second.open)
    await settle()
    expect(second.made[0].url).toBe(`${BASE}/stream?after=0`)
  })

  it('새 알림이면 주문을 다시 읽고 누적 수량을 적는다. 같은 번호는 한 번, 계좌는 묶어서 한 번 읽는다', async () => {
    const calls = fakeServer()
    saveOrder(tracked())
    const { made, open } = streams()
    stop = watchNotices(7, open)
    await settle()
    made[0].push(notice(1, { cumulative: 2 }))
    made[0].push(notice(1, { cumulative: 2 }))
    made[0].push(notice(2, { cumulative: 3 }))
    await settle()
    const view = currentOrders()[0].view
    expect([view.state, view.filledQuantity, view.remainingQuantity]).toEqual(['PARTIALLY_FILLED', 3, 2])
    expect(statusText(currentOrders()[0])).toBe('3주 체결, 2주 남았어요.')
    // 읽는 중에 온 것까지 두 번이면 된다
    expect(calls.filter((call) => call.url === '/api/accounts/7/live-orders/o-1')).toHaveLength(2)
    expect(reloadAccount).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    expect(reloadAccount).toHaveBeenCalledTimes(1)
    // 주문은 보내지 않는다
    expect(calls.filter((call) => call.method === 'POST')).toEqual([])
  })

  it('거부 알림의 수량은 체결로 세지 않는다', async () => {
    fakeServer({ state: 'REJECTED' })
    saveOrder(tracked())
    const { made, open } = streams()
    stop = watchNotices(7, open)
    await settle()
    made[0].push(notice(1, { kind: 'REJECTION', cumulative: 5 }))
    await settle()
    expect(currentOrders()[0].view).toMatchObject({ state: 'REJECTED', filledQuantity: 0 })
  })

  it('늦게 온 조회로 끝난 상태를 되돌리지 않는다', () => {
    saveOrder(tracked('FILLED'))
    applyLookup('o-1', { view: tracked('OPEN').view, manual: false })
    expect(currentOrders()[0].view.state).toBe('FILLED')
  })

  it('다시 붙으면 끝나지 않은 주문을 다시 읽는다', async () => {
    const calls = fakeServer()
    saveOrder(tracked())
    const { made, open } = streams()
    stop = watchNotices(7, open)
    await settle()
    made[0].onopen!()
    await settle()
    expect(calls.some((call) => call.url === '/api/accounts/7/live-orders/o-1')).toBe(true)
  })

  it('연결이 아주 닫히면 마지막 번호 뒤부터 새로 붙는다. 잠깐 끊긴 것은 브라우저에 둔다', async () => {
    fakeServer({ list: [notice(4)] })
    const { made, open } = streams()
    stop = watchNotices(7, open)
    await settle()
    made[0].push(notice(6))
    made[0].onerror!()
    await vi.advanceTimersByTimeAsync(5000)
    expect(made).toHaveLength(1)
    Object.assign(made[0], { readyState: 2 })
    made[0].onerror!()
    await vi.advanceTimersByTimeAsync(2000)
    expect(made[1].url).toBe(`${BASE}/stream?after=6`)
    expect(currentNotices().list.map((item) => item.id)).toEqual([6, 4])
  })

  it.each([401, 404])('%i이면 다시 붙지 않는다', async (status) => {
    fakeServer({ status })
    const { made, open } = streams()
    stop = watchNotices(7, open)
    await vi.advanceTimersByTimeAsync(120_000)
    expect(made).toEqual([])
    expect(refresh).toHaveBeenCalledTimes(status === 401 ? 1 : 0)
  })

  it('읽음 표시는 CSRF 토큰과 함께 보내고 204면 읽은 것으로 둔다', async () => {
    const calls = fakeServer({ list: [notice(3)] })
    stop = watchNotices(7, streams().open)
    await settle()
    await markRead(3)
    expect(calls.at(-1)).toMatchObject({ url: `${BASE}/3/read`, method: 'POST', headers: { 'X-CSRF-TOKEN': 'token-1' } })
    expect(currentNotices().list[0].readAt).not.toBeNull()
  })

  it('모양이 다른 알림은 버리고, 거부 수량이 0이면 수량을 적지 않는다', () => {
    expect(parseNotice(notice(1, { kind: 'PRICE' }))).toBeNull()
    expect(parseNotice(notice(0))).toBeNull()
    expect(parseNotice(notice(1, { venue: 'NXT' }))?.venue).toBe('NXT')
    expect(parseNotice(notice(1))).not.toHaveProperty('venue')
    expect(noticeText(parseNotice(notice(1, { kind: 'REJECTION', cumulative: 0 }))!)).toBe('주문이 거부됐어요.')
  })

  it('체결 알림에 방향, 남은 수량, 서버가 확인한 평균 체결가를 적는다', () => {
    const text = (over: object) => noticeText(parseNotice(notice(1, over))!)
    expect(text({ side: 'BUY', remainingQuantity: 2, averageFillPriceKrw: 49_950.5 })).toBe('매수 누적 1주 체결, 2주 남음. 평균 49,950.5원')
    // 대금을 확인하지 못했으면 지정가로 대신하지 않는다
    expect(text({ side: 'SELL', remainingQuantity: 0, averageFillPriceKrw: null })).toBe('매도 누적 1주 체결. 체결가 미확인')
    expect(text({})).toBe('누적 1주 체결. 체결가 미확인')
  })

  it('100건이면 더 앞의 것을 before로 읽는다', async () => {
    const calls = fakeServer({ list: Array.from({ length: 100 }, (_, i) => notice(200 - i)) })
    stop = watchNotices(7, streams().open)
    await settle()
    expect(currentNotices().more).toBe(true)
    await loadOlder()
    expect(calls.at(-1)!.url).toBe(`${BASE}?before=101`)
    expect([currentNotices().list.length, currentNotices().more]).toEqual([101, false])
  })

  it('오늘 낸 주문이 결과를 기다리는 동안만 그 종목의 시세를 붙여 둔다', () => {
    const other = (symbol: string, id: string): Tracked => {
      const order = tracked()
      return { ...order, view: { ...order.view, id, terms: { ...order.view.terms, symbol } } }
    }
    expect(waitingSymbols([tracked(), tracked()], 7, '2026-12-29')).toEqual(['005930'])
    expect(waitingSymbols(['000660', '035420', '005380', '105560'].map((symbol) => other(symbol, symbol)), 7, '2026-12-29')).toEqual(['000660', '035420', '005380'])
    expect(waitingSymbols([tracked('FILLED')], 7, '2026-12-29')).toEqual([])
    expect(waitingSymbols([tracked()], 8, '2026-12-29')).toEqual([])
    expect(waitingSymbols([tracked()], 7, '2026-12-30')).toEqual([])
    // 취소하지 못하는 NXT 주문은 붙여 둘 까닭이 없다
    const nxt = tracked()
    nxt.view.live.terms = { ...nxt.view.live.terms, venue: 'NXT' }
    expect(waitingSymbols([nxt], 7, '2026-12-29')).toEqual([])
  })
})

describe('늦게 온 제출 응답', () => {
  const sending = () => saveOrder({ ...tracked('DRAFT'), check: 'sending' })
  const held = () => currentOrders()[0]

  afterEach(() => currentOrders().forEach((order) => removeOrder(order.view.id)))

  it('체결을 먼저 알았으면 접수 응답이 되돌리지 않는다', () => {
    sending()
    noteFill('o-1', 5)
    applyLookup('o-1', { view: tracked('FILLED').view, manual: false })
    settleSubmit('o-1', tracked('OPEN').view)
    expect(held().view).toMatchObject({ state: 'FILLED', filledQuantity: 5, remainingQuantity: 0 })
    expect(canCancel(held())).toBe(false)
  })

  it('알림만 받고 조회는 아직이어도 모두 체결된 주문은 취소할 수 없다', () => {
    sending()
    noteFill('o-1', 5)
    settleSubmit('o-1', tracked('OPEN').view)
    expect(held().view).toMatchObject({ state: 'FILLED', filledQuantity: 5 })
    expect(canCancel(held())).toBe(false)
  })

  it('일부 체결을 알면 접수 응답과 늦은 조회가 접수 상태로 돌리지 않는다', () => {
    sending()
    noteFill('o-1', 2)
    settleSubmit('o-1', tracked('OPEN').view)
    applyLookup('o-1', { view: tracked('OPEN').view, manual: false })
    expect(held().view).toMatchObject({ state: 'PARTIALLY_FILLED', filledQuantity: 2, remainingQuantity: 3 })
    expect(canCancel(held())).toBe(true)
  })

  it('응답을 잃어도 이미 확인한 체결은 모르는 주문이 되지 않는다', () => {
    sending()
    noteFill('o-1', 2)
    settleSubmit('o-1', null)
    expect(held()).toMatchObject({ check: 'ok', view: { state: 'PARTIALLY_FILLED', filledQuantity: 2 } })
  })

  it('알림이 없었으면 응답대로 적고, 응답이 없으면 모르는 주문으로 둔다', () => {
    sending()
    settleSubmit('o-1', tracked('OPEN').view)
    expect(held()).toMatchObject({ check: 'ok', view: { state: 'OPEN' } })
    removeOrder('o-1')
    sending()
    settleSubmit('o-1', null)
    expect(held().check).toBe('unknown')
  })
})

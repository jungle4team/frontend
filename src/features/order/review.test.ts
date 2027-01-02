import { afterEach, describe, expect, it, vi } from 'vitest'
import { setOrderQuote } from './quote'
import { forgetCapacity } from './live'
import { cancelReview, confirmReview, readOrderParams, resetReview, reviewState, startOrderReview, type ReviewParams } from './review'
import { currentOrders, removeOrder } from './tracked'

vi.mock('../account/live', () => ({ reloadAccount: vi.fn() }))

const params = { symbol: '005930', side: 'BUY', quantity: 10, order_type: 'LIMIT', limit_price: 72_000 }
const limit: ReviewParams = { symbol: '005930', venue: 'KRX', side: 'BUY', quantity: 10, orderType: 'LIMIT', limitPrice: 72_000 }

/** 상태, 가능 금액, 초안 만들기와 보내기를 흉내 내는 서버. 진짜 주문은 없다. 돌려주는 calls에는 초안과 보내기만 적는다 */
function fakeServer() {
  setOrderQuote({ symbol: limit.symbol, venue: limit.venue, block: '' })
  const calls: string[] = []
  const data = (value: unknown) => new Response(JSON.stringify({ data: value }))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith('/api/trading/status')) return data({ mode: 'LIVE', accountId: 7, accountConnected: true, orderEnabled: true, orderLocked: false, executionFeedConnected: true, reason: 'READY' })
      if (url.includes('/order-capacity')) return data({ buyableAmountKrw: 1_000_000, sellableQuantity: 3 })
      if (!init?.body) throw new Error(url)
      calls.push(url)
      const body = JSON.parse(String(init.body))
      const id = url.match(/\/(o\d+)\/submit$/)?.[1] ?? `o${calls.length}`
      const review = body.review ?? { id, accountId: 7, terms: body, riskPrice: body.limitPrice, expiresAt: '2030-01-01T00:00:00Z', estimatedPrice: null, expectedAmount: null, projectedWeightPercent: null }
      return data({ review, state: body.confirmed ? 'OPEN' : 'DRAFT' })
    }),
  )
  return calls
}

afterEach(() => {
  resetReview()
  forgetCapacity()
  currentOrders().forEach((order) => removeOrder(order.view.id))
  vi.unstubAllGlobals()
})

describe('AI가 보낸 주문 조건', () => {
  it('지정가와 시장가를 읽는다', () => {
    expect({ venue: 'KRX', ...readOrderParams(params) }).toEqual(limit)
    expect(readOrderParams({ ...params, order_type: 'MARKET', limit_price: null })).toMatchObject({ orderType: 'MARKET', limitPrice: null })
  })

  it.each([
    { symbol: '5930' },
    { symbol: 5930 },
    { side: 'BUT' },
    { quantity: 0 },
    { quantity: -1 },
    { quantity: 1.5 },
    { quantity: '10' },
    { order_type: 'STOP' },
    { limit_price: null },
    { limit_price: 0 },
    { order_type: 'MARKET' },
    { limit_price: undefined },
  ])('%o이면 읽지 않는다', (wrong) => {
    expect(readOrderParams({ ...params, ...wrong })).toBeNull()
  })
})

describe('주문 확인', () => {
  it('초안만 만들고, 확인 창에서 누르기 전에는 보내지 않는다', async () => {
    const calls = fakeServer()
    expect(await startOrderReview(limit, '삼성전자')).toEqual({ ok: true })
    expect(calls).toEqual(['/api/accounts/7/live-orders/drafts'])
    expect(reviewState().review?.draft.terms).toMatchObject({ symbol: '005930', side: 'BUY', quantity: 10, limitPrice: 72_000 })

    await confirmReview()
    expect(calls).toEqual(['/api/accounts/7/live-orders/drafts', '/api/accounts/7/live-orders/o1/submit'])
    expect(reviewState().review).toBeNull()
  })

  it('취소하면 보낼 것이 남지 않는다', async () => {
    const calls = fakeServer()
    await startOrderReview(limit, '삼성전자')
    cancelReview()
    await confirmReview()
    expect(calls).toEqual(['/api/accounts/7/live-orders/drafts'])
  })

  it('확인 단추를 두 번 눌러도 한 번만 보낸다', async () => {
    const calls = fakeServer()
    await startOrderReview(limit, '삼성전자')
    await Promise.all([confirmReview(), confirmReview()])
    expect(calls.filter((url) => url.endsWith('/submit'))).toHaveLength(1)
  })

  it('새 검토가 오면 늦게 온 옛 초안은 버린다', async () => {
    fakeServer()
    const first = startOrderReview(limit, '삼성전자')
    const second = startOrderReview({ ...limit, quantity: 2 }, '삼성전자')
    expect((await first).ok).toBe(false)
    expect((await second).ok).toBe(true)
    expect(reviewState().review?.draft.terms.quantity).toBe(2)
  })

  it('시장가는 현재가로 바꿔 넣지 않고 초안도 만들지 않는다', async () => {
    const calls = fakeServer()
    const result = await startOrderReview({ ...limit, orderType: 'MARKET', limitPrice: null }, '삼성전자')
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining('시장가') })
    expect(calls).toEqual([])
  })

  it('호가 단위가 안 맞거나 팔 수량이 넘으면 초안을 만들지 않는다', async () => {
    const calls = fakeServer()
    expect((await startOrderReview({ ...limit, limitPrice: 72_050 }, '삼성전자')).ok).toBe(false)
    expect((await startOrderReview({ ...limit, side: 'SELL', quantity: 1000 }, '삼성전자')).ok).toBe(false)
    expect(calls).toEqual([])
  })

  it('초안을 못 만들면 옛 초안으로 가지 않는다', async () => {
    fakeServer()
    await startOrderReview(limit, '삼성전자')
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('fetch failed'))))
    expect(await startOrderReview(limit, '삼성전자')).toEqual({ ok: false, message: '주문 서버를 확인하지 못했어요.' })
    expect(reviewState().review).toBeNull()
  })
})

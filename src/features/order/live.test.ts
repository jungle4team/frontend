import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setOrderQuote } from './quote'
import { createLiveCancel, createLiveDraft, findLive, forgetCapacity, submitLive } from './live'
import { cancelReview, confirmReview, dropOtherDraft, resetReview, reviewState, startCancelReview, startOrderReview, type ReviewParams } from './review'
import { orderTarget, permitProblem, readStatus } from './target'
import { canCancel, currentOrders, noteFill, removeOrder, setOrderAccount, statusText, type Tracked } from './tracked'
import type { OrderState, OrderView } from './types'

const session = vi.hoisted(() => ({ value: { status: 'member', me: { userId: 1, csrfToken: 'token-1' } } as object }))
vi.mock('../auth/session', () => ({ currentSession: () => session.value, useSession: () => session.value, refreshSession: vi.fn() }))
vi.mock('../account/live', () => ({ reloadAccount: vi.fn() }))

const BASE = '/api/accounts/7/live-orders'
const limit: ReviewParams = { symbol: '005930', venue: 'KRX', side: 'BUY', quantity: 2, orderType: 'LIMIT', limitPrice: 70_000 }

type Call = { url: string; method: string; headers: Record<string, string>; body: any }
type Reply = { status: number; code: string; message: string; reason?: string } | 'down' | null

/** 주문할 수 있는 상태의 응답(프론트 연동 안내 · 실전 주문 상태) */
const READY = { mode: 'LIVE', accountId: 7, accountConnected: true, orderEnabled: true, orderLocked: false, executionFeedConnected: true, reason: 'READY' }

/** 당일 주문의 한 줄. 조건은 모두 같고 번호만 다르다 */
const row = (orderId: string, i = 0, over: object = {}) => ({ orderId, clientOrderId: 'c-1', orderNo: `000000${71 + i}`, symbol: '005930', side: 'BUY', venue: 'KRX', quantity: 2, remainingQuantity: 2, cancelable: true, ...over })

/** 실전 주문 서버 흉내. 어떤 요청도 밖으로 나가지 않는다 */
function fakeServer(options: { submit?: Reply; draft?: Reply; echo?: (review: any) => object; cancelState?: OrderState; lookup?: () => Reply; instrument?: object | null; stored?: OrderState; recovered?: { state: OrderState; manualReviewRequired: boolean }; cash?: number; status?: () => object; today?: (drafts: Map<string, any>) => object[] } = {}) {
  const calls: Call[] = []
  const drafts = new Map<string, any>()
  let stored: OrderState = options.stored ?? 'DRAFT'
  const data = (value: unknown) => new Response(JSON.stringify({ data: value }))
  const error = (status: number, code: string, message = '', reason?: string) => new Response(JSON.stringify({ status, code, message, reason }), { status })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      const body = init?.body ? JSON.parse(String(init.body)) : undefined
      calls.push({ url, method, headers: (init?.headers ?? {}) as Record<string, string>, body })
      if (url.startsWith('/api/trading/status')) return data({ ...(options.status?.() ?? READY), ...(url.includes('?') && options.instrument !== undefined && { instrument: options.instrument }) })
      if (url.startsWith('/api/accounts/7/order-capacity')) return data({ buyableAmountKrw: options.cash ?? 1_000_000, sellableQuantity: 3 })
      if (url === '/api/accounts/7/orders/today') return data({ history: { orders: options.today?.(drafts) ?? [...drafts].map(([id, { terms }], i) => row(id, i, { clientOrderId: terms.clientOrderId })) } })
      if (url === `${BASE}/drafts`) {
        if (options.draft && options.draft !== 'down') return error(options.draft.status, options.draft.code, options.draft.message, options.draft.reason)
        const id = `id-${drafts.size + 1}`
        const review = { id, accountId: 7, terms: body, riskPrice: 70_000, expiresAt: '2030-01-01T00:00:00Z', estimatedPrice: 70_000, expectedAmount: 140_000, projectedWeightPercent: 21.5 }
        drafts.set(id, review)
        return data({ review: options.echo?.(review) ?? review, state: body.kind === 'CANCEL' ? options.cancelState ?? 'DRAFT' : 'DRAFT' })
      }
      if (url.endsWith('/submit')) {
        if (options.submit === 'down') throw new TypeError('fetch failed')
        if (options.submit) return error(options.submit.status, options.submit.code, options.submit.message)
        stored = 'OPEN'
        return data({ review: body.review, state: stored })
      }
      if (url.endsWith('/recover')) return data(options.recovered ?? { state: 'OPEN', manualReviewRequired: false })
      const failed = options.lookup?.()
      if (failed === 'down') throw new TypeError('fetch failed')
      const review = drafts.get(url.slice(BASE.length + 1))
      return review ? data({ review, state: stored }) : error(403, 'FORBIDDEN', '주문 권한을 확인해 주세요.')
    }),
  )
  return calls
}

const submits = (calls: Call[]) => calls.filter((call) => call.url.endsWith('/submit'))

async function draftView(): Promise<OrderView> {
  const result = await createLiveDraft(7, 'KRX', { clientOrderId: 'c-1', symbol: '005930', side: 'BUY', quantity: 2, limitPrice: 70_000 })
  if (!result.ok || !result.data) throw new Error('초안이 없다')
  return result.data
}

beforeEach(() => {
  setOrderQuote({ symbol: limit.symbol, venue: 'KRX', block: '' })
  session.value = { status: 'member', me: { userId: 1, csrfToken: 'token-1' } }
})

afterEach(() => {
  resetReview()
  forgetCapacity()
  currentOrders().forEach((order) => removeOrder(order.view.id))
  vi.unstubAllGlobals()
})

describe('주문 상태', () => {
  const read = (data: object) => readStatus({ ok: true, data: { ...READY, ...data } })
  const failure = (status: number, code: string) => new Response(JSON.stringify({ status, code, message: '' }), { status })

  it('READY이고 조건이 모두 맞을 때만 검토를 연다', () => {
    expect(read({})).toEqual({ ready: true, accountId: 7, feed: true })
    expect(read({ executionFeedConnected: false })).toEqual({ ready: true, accountId: 7, feed: false })
    for (const wrong of [{ accountConnected: false }, { orderEnabled: false }, { orderLocked: true }, { accountId: null }, { accountId: 0 }, { mode: 'PAPER' }, { reason: 'SOMETHING_NEW' }]) {
      expect(read(wrong)).toMatchObject({ ready: false, reason: 'UNKNOWN' })
    }
  })

  it.each(['ACCOUNT_REQUIRED', 'MULTIPLE_ACCOUNTS', 'ORDER_LOCKED', 'NO_PERMISSION', 'LIVE_DISABLED', 'CONSENT_REQUIRED'])('%s이면 막는다', (reason) => {
    expect(read({ reason })).toMatchObject({ ready: false, reason })
  })

  it('DISABLED에서 계좌 연결이 확인된 경우에만 알림용 ID를 유지한다', () => {
    const disabled = { mode: 'DISABLED', orderEnabled: false, reason: 'LIVE_DISABLED' }
    expect(read(disabled)).toEqual({ ready: false, reason: 'LIVE_DISABLED', accountId: 7 })
    for (const invalid of [{ accountConnected: false }, { accountId: 0 }, { accountId: '7' }, { accountId: 7.1 }]) {
      expect(read({ ...disabled, ...invalid }).accountId).toBeUndefined()
    }
  })

  it('DISABLED에서 미연결 계좌를 쓰지 않는다', () => {
    expect(read({ mode: 'DISABLED', accountId: null, reason: 'LIVE_DISABLED' })).toEqual({ ready: false, reason: 'LIVE_DISABLED' })
  })

  it.each<[number, string, string]>([
    [401, 'UNAUTHORIZED', 'LOGIN_REQUIRED'],
    [403, 'CONSENT_REQUIRED', 'CONSENT_REQUIRED'],
    [404, 'NOT_FOUND', 'UNKNOWN'],
    [500, 'INTERNAL_SERVER_ERROR', 'UNKNOWN'],
  ])('HTTP %i(%s)는 %s', async (status, code, reason) => {
    vi.stubGlobal('fetch', vi.fn(async () => failure(status, code)))
    expect(await orderTarget()).toMatchObject({ ready: false, reason })
  })

  it('시간 초과와 알 수 없는 응답은 막는다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new DOMException('', 'TimeoutError'))))
    expect(await orderTarget()).toMatchObject({ ready: false, reason: 'UNKNOWN' })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>')))
    expect(await orderTarget()).toMatchObject({ ready: false, reason: 'UNKNOWN' })
  })

  it('상태 조회에는 본문, CSRF 헤더, 계좌 번호를 싣지 않는다', async () => {
    const calls = fakeServer()
    await orderTarget()
    expect(calls).toEqual([{ url: '/api/trading/status', method: 'GET', headers: {}, body: undefined }])
  })

  it('로그인하지 않았으면 묻지 않고 막는다', async () => {
    const calls = fakeServer()
    session.value = { status: 'guest' }
    expect(await orderTarget()).toMatchObject({ ready: false, reason: 'LOGIN_REQUIRED' })
    expect(calls).toEqual([])
  })

  it('막힌 상태면 초안을 만들지 않고 까닭을 알려 준다', async () => {
    const calls = fakeServer({ status: () => ({ ...READY, accountId: null, reason: 'MULTIPLE_ACCOUNTS' }) })
    expect(await startOrderReview(limit, '삼성전자')).toEqual({ ok: false, message: expect.stringContaining('여러 개') })
    expect(calls.map((call) => call.url)).toEqual(['/api/trading/status'])
  })

  it.each([
    ['계좌가 바뀌면', { accountId: 8 }],
    ['권한이 없어지면', { reason: 'NO_PERMISSION', orderEnabled: false }],
  ])('검토와 제출 사이에 %s 앞 초안을 보내지 않는다', async (_, change) => {
    let now: object = READY
    const calls = fakeServer({ status: () => now })
    expect((await startOrderReview(limit, '삼성전자')).ok).toBe(true)
    now = { ...READY, ...change }
    await confirmReview()
    expect(submits(calls)).toEqual([])
    expect(currentOrders()).toEqual([])
    expect(reviewState()).toMatchObject({ review: null, refused: { symbol: '005930', message: expect.stringContaining('보내지 않았어요') } })
  })
})

describe('실전 주문 요청', () => {
  it('초안은 거래일과 CSRF 토큰을 붙여 보낸다', async () => {
    const calls = fakeServer()
    await draftView()
    expect(calls[0]).toMatchObject({ url: `${BASE}/drafts`, method: 'POST', headers: { 'X-CSRF-TOKEN': 'token-1' } })
    expect(calls[0].body).toEqual({ clientOrderId: 'c-1', tradingDay: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), kind: 'LIMIT', venue: 'KRX', symbol: '005930', side: 'BUY', quantity: 2, limitPrice: 70_000, originalClientOrderId: null })
  })

  it('확인할 때 받은 review를 그대로 confirmed와 함께 보낸다', async () => {
    const calls = fakeServer()
    const view = await draftView()
    expect(await submitLive(view)).toMatchObject({ kind: 'done', view: { state: 'OPEN' } })
    expect(submits(calls)[0].body).toEqual({ review: view.live, confirmed: true })
  })

  it.each<[string, Reply]>([
    ['접수 확인 중(409)', { status: 409, code: 'OUTCOME_UNKNOWN', message: '' }],
    ['서버 오류', { status: 500, code: 'INTERNAL_SERVER_ERROR', message: '' }],
    ['응답 없음', 'down'],
  ])('%s이면 모르는 주문으로 두고 다시 보내지 않는다', async (_, submit) => {
    const calls = fakeServer({ submit })
    expect(await submitLive(await draftView())).toEqual({ kind: 'unknown' })
    expect(submits(calls)).toHaveLength(1)
  })

  it('잠긴 계좌는 서버의 까닭을 보여 주며 거절로 본다', async () => {
    fakeServer({ submit: { status: 403, code: 'ORDER_LOCKED', message: '다시 인증해 주세요.' } })
    expect(await submitLive(await draftView())).toEqual({ kind: 'refused', message: '다시 인증해 주세요.' })
  })

  it.each<[OrderState, string]>([
    ['DRAFT', 'refused'],
    ['REJECTED', 'refused'],
    ['SUBMITTING', 'unknown'],
    ['UNKNOWN', 'unknown'],
    ['OPEN', 'done'],
  ])('409면 서버에 남은 상태(%s)로 가린다', async (stored, kind) => {
    const calls = fakeServer({ submit: { status: 409, code: 'ORDER_UNAVAILABLE', message: '' }, stored })
    expect((await submitLive(await draftView())).kind).toBe(kind)
    expect(submits(calls)).toHaveLength(1)
  })

  it('접수 여부를 모르면 대조만 부탁하고 주문은 보내지 않는다', async () => {
    const calls = fakeServer({ stored: 'UNKNOWN', recovered: { state: 'UNKNOWN', manualReviewRequired: true } })
    expect(await findLive(await draftView())).toMatchObject({ manual: true, view: { state: 'UNKNOWN' } })
    expect(calls.at(-1)).toMatchObject({ url: `${BASE}/id-1/recover`, method: 'POST', headers: { 'X-CSRF-TOKEN': 'token-1' } })
    expect(submits(calls)).toEqual([])
  })

  it.each(['KRX_STALE', 'NXT_TIME', 'NXT_DISCONNECTED'])('보내기 전 검사(%s)에서 막힌 것은 조회하지 않고 서버의 까닭을 보인다', async (code) => {
    const calls = fakeServer({ submit: { status: 409, code, message: '주문을 전송하지 않았어요.' } })
    expect(await submitLive(await draftView())).toEqual({ kind: 'refused', message: '주문을 전송하지 않았어요.' })
    expect(calls.at(-1)!.url).toMatch(/submit$/)
  })

  it('취소는 당일 주문에서 그 주문 한 줄을 찾아 번호와 남은 수량을 그대로 보낸다', async () => {
    // 조건이 같은 주문이 둘이어도 orderId로만 고른다
    const calls = fakeServer({ today: () => [row('other', 0, { clientOrderId: 'c-2' }), row('id-1', 1, { remainingQuantity: 1 })] })
    expect((await createLiveCancel(await draftView())).ok).toBe(true)
    expect(calls.at(-1)!.body).toMatchObject({ kind: 'CANCEL', originalClientOrderId: 'c-1', originalOrderNo: '00000072', limitPrice: null, quantity: 1 })
    expect(calls.at(-1)!.body.clientOrderId).not.toBe('c-1')
  })

  it.each([
    ['내역에 없는 주문', []],
    ['취소할 수 없는 주문', [row('id-1', 0, { cancelable: false })]],
    ['번호를 모르는 주문', [row('id-1', 0, { orderNo: '' })]],
    ['클라이언트 번호가 다른 주문', [row('id-1', 0, { clientOrderId: 'c-9' })]],
    ['남은 수량이 없는 주문', [row('id-1', 0, { remainingQuantity: 0 })]],
    ['다른 종목', [row('id-1', 0, { symbol: '000660' })]],
    ['다른 방향', [row('id-1', 0, { side: 'SELL' })]],
    ['다른 거래소', [row('id-1', 0, { venue: 'NXT' })]],
    ['미확인 거래소', [row('id-1', 0, { venue: null })]],
    ['음수 잔량', [row('id-1', 0, { remainingQuantity: -1 })]],
    ['소수 잔량', [row('id-1', 0, { remainingQuantity: 0.5 })]],
    ['원주문보다 큰 잔량', [row('id-1', 0, { remainingQuantity: 3 })]],
    ['원주문과 다른 수량', [row('id-1', 0, { quantity: 3 })]],
    ['같은 주문이 두 줄', [row('id-1', 0), row('id-1', 1)]],
  ])('%s이면 취소 초안을 만들지 않는다', async (_, today) => {
    const calls = fakeServer({ today: () => today })
    const view = await draftView()
    const before = calls.filter((call) => call.url.endsWith('/drafts')).length
    expect((await createLiveCancel(view)).ok).toBe(false)
    expect(calls.filter((call) => call.url.endsWith('/drafts'))).toHaveLength(before)
  })

  it('취소 초안 응답이 이미 접수된 상태면 확인 창을 열지 않는다', async () => {
    const calls = fakeServer({ cancelState: 'OPEN' })
    const view = await draftView()
    expect((await startCancelReview({ name: '삼성전자', view, check: 'ok' })).ok).toBe(false)
    expect(reviewState().review).toBeNull()
    expect(submits(calls)).toHaveLength(0)
    expect(calls.at(-1)?.body?.kind).toBe('CANCEL')
  })

  it('서버가 돌려준 취소 대상이 다르면 확인 창을 띄우지 않는다', async () => {
    fakeServer({ echo: (review) => (review.terms.kind === 'CANCEL' ? { ...review, terms: { ...review.terms, originalOrderNo: '00000099' } } : review) })
    expect((await createLiveCancel(await draftView())).ok).toBe(false)
  })
})

describe('실전 주문 확인', () => {
  it('초안까지만 만들고, 누른 뒤에 한 번만 보낸다', async () => {
    const calls = fakeServer()
    expect(await startOrderReview(limit, '삼성전자', '삼전 2주 7만원에 사줘')).toEqual({ ok: true })
    expect(submits(calls)).toEqual([])
    await Promise.all([confirmReview(), confirmReview()])
    expect(submits(calls)).toHaveLength(1)
    expect(currentOrders()[0]).toMatchObject({ check: 'ok', view: { state: 'OPEN' } })
  })

  it('초안을 만들기 전에 그 종목과 거래소의 권한을 묻고, 없거나 수량을 넘으면 초안을 만들지 않는다', async () => {
    const drafts = (calls: Call[]) => calls.filter((call) => call.url.endsWith('/drafts')).length
    setOrderQuote({ symbol: limit.symbol, venue: 'NXT', block: '' })
    const calls = fakeServer({ instrument: { symbol: '005930', venue: 'NXT', permitted: true, maxQuantity: 2 } })
    expect((await startOrderReview({ ...limit, venue: 'NXT' }, '삼성전자')).ok).toBe(true)
    expect(calls.some((call) => call.url === '/api/trading/status?symbol=005930&venue=NXT')).toBe(true)
    cancelReview()
    expect(await startOrderReview({ ...limit, venue: 'NXT', quantity: 3 }, '삼성전자')).toEqual({ ok: false, message: expect.stringContaining('2주까지') })
    expect(drafts(calls)).toBe(1)
    setOrderQuote({ symbol: limit.symbol, venue: 'KRX', block: '' })
    // 권한이 없거나, 묻지 않은 거래소의 답이면 막는다
    for (const instrument of [{ symbol: '005930', venue: 'KRX', permitted: false, maxQuantity: 0 }, { symbol: '005930', venue: 'NXT', permitted: true, maxQuantity: 9 }]) {
      const refused = fakeServer({ instrument })
      expect(await startOrderReview(limit, '삼성전자')).toEqual({ ok: false, message: expect.stringContaining('KRX에 주문할 수 없어요') })
      expect(drafts(refused)).toBe(0)
    }
    // 이 필드가 없는 서버는 초안에서 가린다
    fakeServer()
    expect((await startOrderReview(limit, '삼성전자')).ok).toBe(true)
    expect(permitProblem(undefined, 'KRX', 100)).toBe('')
  })

  it('거래소나 종목을 바꾸면 만들던 초안과 확인 창을 버리고, 보내는 중인 주문은 둔다', async () => {
    const calls = fakeServer()
    await startOrderReview(limit, '삼성전자')
    dropOtherDraft('005930', 'KRX')
    expect(reviewState().review).not.toBeNull()
    dropOtherDraft('005930', 'NXT')
    expect(reviewState().review).toBeNull()

    const making = startOrderReview(limit, '삼성전자')
    dropOtherDraft('000660', 'KRX')
    expect((await making).ok).toBe(false)
    expect(reviewState()).toMatchObject({ review: null, busy: null })

    await startOrderReview(limit, '삼성전자')
    const sending = confirmReview()
    dropOtherDraft('005930', 'NXT')
    await sending
    expect(submits(calls)).toHaveLength(1)
    expect(currentOrders()[0]).toMatchObject({ check: 'ok', view: { state: 'OPEN' } })
  })

  it('NXT를 골랐으면 NXT 초안을 만들고, 돌려준 거래소가 다르거나 없으면 확인 창을 열지 않는다', async () => {
    setOrderQuote({ symbol: limit.symbol, venue: 'NXT', block: '' })
    const calls = fakeServer()
    expect((await startOrderReview({ ...limit, venue: 'NXT' }, '삼성전자')).ok).toBe(true)
    expect(calls.find((call) => call.url.endsWith('/drafts'))!.body.venue).toBe('NXT')
    expect(reviewState().review?.draft.live.terms.venue).toBe('NXT')
    cancelReview()
    for (const venue of ['KRX', undefined]) {
      fakeServer({ echo: (review) => ({ ...review, terms: { ...review.terms, venue } }) })
      expect(await startOrderReview({ ...limit, venue: 'NXT' }, '삼성전자')).toEqual({ ok: false, message: expect.stringContaining('요청과 달라') })
      expect(reviewState().review).toBeNull()
    }
    setOrderQuote({ symbol: limit.symbol, venue: 'KRX', block: '' })
    // 거래소를 돌려주지 않던 서버의 KRX 주문은 그대로 된다
    fakeServer({ echo: (review) => ({ ...review, terms: { ...review.terms, venue: undefined } }) })
    expect((await startOrderReview(limit, '삼성전자')).ok).toBe(true)
  })

  it.each([
    ['방향', { side: 'SELL' }],
    ['수량', { quantity: 20 }],
    ['가격', { limitPrice: 71_000 }],
    ['종목', { symbol: '000660' }],
  ])('서버가 돌려준 %s이 요청과 다르면 확인 창을 열지 않는다', async (_, wrong) => {
    fakeServer({ echo: (review) => ({ ...review, terms: { ...review.terms, ...wrong } }) })
    expect((await startOrderReview(limit, '삼성전자')).ok).toBe(false)
    expect(reviewState()).toMatchObject({ review: null, busy: null })
  })

  it.each(['녹화 시세', '거래일 불일치', '재연결 중'])('%s는 초안 요청 전에 차단한다', async (block) => {
    const calls = fakeServer()
    setOrderQuote({ symbol: limit.symbol, venue: 'KRX', block })
    expect(await startOrderReview(limit, '삼성전자')).toEqual({ ok: false, message: block })
    expect(calls.some((c) => c.url.endsWith('/drafts'))).toBe(false)
  })

  it.each(['시세 단절', '만료'])('마지막 상태 조회 중 %s이면 저장하거나 전송하지 않는다', async (why) => {
    const calls = fakeServer()
    await startOrderReview(limit, '삼성전자')
    const previous = fetch
    let resume!: () => void
    const gate = new Promise<void>((resolve) => (resume = resolve))
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url === '/api/trading/status') await gate
      return previous(url, init)
    })
    const confirming = confirmReview()
    if (why === '만료') vi.spyOn(Date, 'now').mockReturnValue(Date.parse(reviewState().review!.draft.expiresAt))
    else setOrderQuote({ symbol: limit.symbol, venue: 'KRX', block: why })
    resume()
    try {
      await confirming
      expect(submits(calls)).toHaveLength(0)
      expect(currentOrders()).toHaveLength(0)
      expect(reviewState().refused?.message).toContain(why === '만료' ? '시간이 지나' : why)
    } finally {
      vi.restoreAllMocks()
    }
  })

  it('확인할 수 있는 시간이 지난 초안은 보내지 않는다', async () => {
    const calls = fakeServer({ echo: (review) => ({ ...review, expiresAt: '2020-01-01T00:00:00Z' }) })
    await startOrderReview(limit, '삼성전자')
    await confirmReview()
    expect(submits(calls)).toEqual([])
    expect(reviewState()).toMatchObject({ review: null, refused: { message: expect.stringContaining('시간이 지나') } })
  })

  it('가능 금액이 모자라다는 답이면 까닭을 보이고 금액을 새로 읽는다', async () => {
    const draft = { status: 409, code: 'ORDER_UNAVAILABLE', message: '매수 가능 금액을 확인하세요.', reason: 'INSUFFICIENT_BUYING_POWER' }
    const calls = fakeServer({ draft })
    expect(await startOrderReview(limit, '삼성전자')).toEqual({ ok: false, message: draft.message })
    await startOrderReview(limit, '삼성전자')
    expect(calls.filter((call) => call.url.includes('order-capacity'))).toHaveLength(2)
    // 모르는 까닭이면 서버의 말만 보인다
    fakeServer({ draft: { ...draft, reason: 'SOMETHING_NEW' } })
    expect(await startOrderReview(limit, '삼성전자')).toEqual({ ok: false, message: draft.message })
  })

  it('응답을 잃으면 같은 번호의 상태만 읽고, 서버에 닿지 못하면 간격을 늘려 다시 읽는다', async () => {
    vi.useFakeTimers()
    let reach = false
    const calls = fakeServer({ submit: 'down', stored: 'OPEN', lookup: () => (reach ? null : 'down') })
    const lookups = () => calls.filter((call) => call.method === 'GET' && call.url === `${BASE}/id-1`).length
    await startOrderReview(limit, '삼성전자')
    await confirmReview()
    await vi.advanceTimersByTimeAsync(0)
    expect(lookups()).toBe(1)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(lookups()).toBe(2)
    expect(currentOrders()[0].check).toBe('unknown')
    reach = true
    await vi.advanceTimersByTimeAsync(5_000)
    expect(currentOrders()[0]).toMatchObject({ check: 'ok', view: { state: 'OPEN' } })
    await vi.advanceTimersByTimeAsync(120_000)
    expect(lookups()).toBe(3)
    expect(submits(calls)).toHaveLength(1)
    vi.useRealTimers()
  })

  it('NXT 주문은 여기서 취소하지 않는다', async () => {
    setOrderQuote({ symbol: limit.symbol, venue: 'NXT', block: '' })
    fakeServer()
    await startOrderReview({ ...limit, venue: 'NXT' }, '삼성전자')
    await confirmReview()
    expect(currentOrders()[0].view.state).toBe('OPEN')
    expect(canCancel(currentOrders()[0])).toBe(false)
    expect(statusText(currentOrders()[0])).toContain('취소는 한국투자증권 앱')
  })

  it('닫으면 보내지 않는다', async () => {
    const calls = fakeServer()
    await startOrderReview(limit, '삼성전자')
    cancelReview()
    await confirmReview()
    expect(submits(calls)).toEqual([])
  })

  it('팔 수 있는 수량을 넘으면 초안을 만들지 않는다', async () => {
    const calls = fakeServer()
    expect((await startOrderReview({ ...limit, side: 'SELL', quantity: 4 }, '삼성전자')).ok).toBe(false)
    expect(calls.filter((call) => call.method === 'POST')).toEqual([])
  })

  it('시장가 기준 금액이 모자라도 지정가 매수는 서버가 가리게 둔다. 수량도 고치지 않는다', async () => {
    const calls = fakeServer({ cash: 0 })
    expect((await startOrderReview(limit, '삼성전자')).ok).toBe(true)
    expect(calls.find((call) => call.url.endsWith('/drafts'))!.body.quantity).toBe(2)
    expect(calls.some((call) => call.url.includes('order-capacity?symbol=005930&limitPriceKrw=70000'))).toBe(true)
  })

  it('모르는 주문이 남으면 새 주문을 막는다', async () => {
    fakeServer({ submit: 'down' })
    await startOrderReview(limit, '삼성전자')
    await confirmReview()
    expect(currentOrders()[0].check).toBe('unknown')
    expect((await startOrderReview(limit, '삼성전자')).ok).toBe(false)
  })

  it('다른 사용자에게는 모르는 주문이 보이지도 막지도 않고, 돌아오면 다시 지킨다', async () => {
    fakeServer({ submit: 'down' })
    await startOrderReview(limit, '삼성전자')
    await confirmReview()
    expect(currentOrders()).toHaveLength(1)

    session.value = { status: 'member', me: { userId: 2, csrfToken: 'token-2' } }
    resetReview()
    expect(currentOrders()).toEqual([])
    vi.unstubAllGlobals()
    fakeServer()
    expect(await startOrderReview(limit, '삼성전자')).toEqual({ ok: true })
    cancelReview()

    session.value = { status: 'member', me: { userId: 1, csrfToken: 'token-1' } }
    expect(currentOrders()[0].check).toBe('unknown')
    expect((await startOrderReview(limit, '삼성전자')).ok).toBe(false)
  })

  it('같은 사용자라도 다른 계좌의 모르는 주문은 새 계좌를 막지 않는다', async () => {
    fakeServer({ submit: 'down' })
    await startOrderReview(limit, '삼성전자')
    await confirmReview()
    expect(currentOrders()).toHaveLength(1)

    setOrderAccount(1, 8)
    expect(currentOrders()).toEqual([])
    setOrderAccount(1, 7)
    expect(currentOrders()[0].check).toBe('unknown')
  })

  it('보내는 동안 계정이 바뀌면 늦은 응답이 새 사람의 화면과 목록에 섞이지 않는다', async () => {
    let answer: (() => void) | undefined
    fakeServer({ submit: { status: 403, code: 'ORDER_LOCKED', message: '다시 인증해 주세요.' } })
    const server = globalThis.fetch
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url.endsWith('/submit')) await new Promise<void>((resolve) => (answer = resolve))
      return server(url, init)
    })
    await startOrderReview(limit, '삼성전자')
    const sending = confirmReview()
    await vi.waitFor(() => expect(answer).toBeDefined())
    session.value = { status: 'member', me: { userId: 2, csrfToken: 'token-2' } }
    resetReview()
    answer!()
    await sending
    expect(reviewState().refused).toBeNull()
    expect(currentOrders()).toEqual([])
    session.value = { status: 'member', me: { userId: 1, csrfToken: 'token-1' } }
  })

  it('제출 응답보다 체결 알림이 먼저 오면 응답이 늦게 와도 체결로 남는다', async () => {
    let answer: (() => void) | undefined
    fakeServer()
    const server = globalThis.fetch
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url.endsWith('/submit')) await new Promise<void>((resolve) => (answer = resolve))
      return server(url, init)
    })
    await startOrderReview(limit, '삼성전자')
    const sending = confirmReview()
    await vi.waitFor(() => expect(answer).toBeDefined())
    noteFill('id-1', 2)
    answer!()
    await sending
    expect(currentOrders()[0].view).toMatchObject({ state: 'FILLED', filledQuantity: 2, remainingQuantity: 0 })
    expect(canCancel(currentOrders()[0])).toBe(false)
  })

  it.each([
    ['새 답이 먼저 오면', [1, 0]],
    ['옛 답이 먼저 오면', [0, 1]],
  ])('제출 전 확인 뒤에 잠금 상태를 새로 받았으면 %s 보내지 않는다', async (_, order) => {
    const calls = fakeServer()
    await startOrderReview(limit, '삼성전자')
    const server = globalThis.fetch
    const waiting: ((value: object) => void)[] = []
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
      url === '/api/trading/status'
        ? new Promise<Response>((resolve) => waiting.push((value) => resolve(new Response(JSON.stringify({ data: value })))))
        : server(url, init),
    )
    const sending = confirmReview()
    const newer = orderTarget()
    const answers = [READY, { ...READY, orderLocked: true, reason: 'ORDER_LOCKED' }]
    for (const index of order) {
      waiting[index](answers[index])
      await new Promise((resolve) => setTimeout(resolve))
    }
    await Promise.all([sending, newer])
    expect(submits(calls)).toEqual([])
    expect(reviewState().refused?.message).toContain('잠겼어요')
  })

  it('취소도 확인 창에서 눌러야 나가고, 원래 주문에 취소 확인 중으로 적는다', async () => {
    const calls = fakeServer()
    await startOrderReview(limit, '삼성전자')
    await confirmReview()
    setOrderQuote(null)
    expect(await startCancelReview(currentOrders()[0])).toEqual({ ok: true })
    expect(submits(calls)).toHaveLength(1)
    expect(reviewState().review?.draft.live.terms.kind).toBe('CANCEL')
    await confirmReview()
    expect(submits(calls)).toHaveLength(2)
    expect(currentOrders()).toHaveLength(1)
    expect(currentOrders()[0].view.cancelPending).toBe(true)
  })

  it('일부 체결된 KRX 주문은 남은 수량을 취소할 수 있고, NXT 주문은 한투 앱으로 안내한다', async () => {
    fakeServer()
    const view = await draftView()
    const order: Tracked = { name: '삼성전자', check: 'ok', view: { ...view, state: 'PARTIALLY_FILLED' } }
    expect(canCancel(order)).toBe(true)
    expect(statusText(order)).not.toContain('한국투자증권 앱')
    const nxt: Tracked = { ...order, view: { ...order.view, live: { ...view.live, terms: { ...view.live.terms, venue: 'NXT' } } } }
    expect(canCancel(nxt)).toBe(false)
    expect(statusText(nxt)).toContain('한국투자증권 앱')
  })
})

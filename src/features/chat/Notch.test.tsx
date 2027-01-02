// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '../../pages/agentActions'
import { orderFill, rememberStockView, setOrderFill, stockView } from '../../pages/stockView'
import { viewControls } from '../../pages/viewControls'
import { dropRequest } from '../agent/actions'
import type { AgentResponse } from '../agent/api'
import { forgetCapacity } from '../order/live'
import { setOrderQuote } from '../order/quote'
import { confirmReview, dropOtherDraft, resetReview, reviewState, setOrderWriting, startOrderReview } from '../order/review'
import { currentOrders, removeOrder } from '../order/tracked'
import { setCatalog } from '../stock/catalog'
import { STOCKS } from '../stock/testData'
import { startLive, type ScreenResult } from '../voice/live'
import { usedToday } from './history'
import { Notch } from './Notch'
import type { ChartAction } from './voiceChart'

vi.mock('../../shared/ui/sideScroll', () => ({ sideScroll: vi.fn() }))
vi.mock('../account/live', () => ({ reloadAccount: vi.fn(), accountNote: vi.fn() }))
vi.mock('../voice/live', () => ({
  voiceSession: async () => ({ limit: 120 }),
  startLive: vi.fn(),
}))

const action: ChartAction = { type: 'update_chart', params: {
  stock_name: '삼성전자', frame: null, enable: [], disable: [], clear_all: false, ma_mode: null, periods: [],
} }

let root: Root
const stop = vi.fn()
const apply = vi.fn()
const undoButton = () => [...document.querySelectorAll<HTMLButtonElement>('.voice-bar button')]
  .find(button => button.textContent === '되돌리기')

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  setCatalog(STOCKS)
  const controls = viewControls('home', 'light', vi.fn())
  const read = () => ({ ...controls.read(), symbol: '000660' })
  location.hash = '#stock'
  vi.mocked(startLive).mockImplementation(ui => {
    ui.ready(Date.now() + 120000)
    return { stop, play: vi.fn() }
  })
  root = createRoot(document.body.appendChild(document.createElement('div')))
  await act(() => root.render(<Notch controls={{ read, apply }} />))
  for (const selector of ['.notch-title', '.voice-toggle', '.voice-bar .send']) {
    await act(() => document.querySelector<HTMLButtonElement>(selector)!.click())
  }
})

afterEach(() => {
  act(() => root.unmount())
  document.body.replaceChildren()
  localStorage.clear()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

it('주문 확인 중에는 음성 종목 변경과 횟수 차감을 막고 닫은 뒤 새 명령을 받는다', () => {
  const { command } = vi.mocked(startLive).mock.calls[0][0]
  const dialog = document.body.appendChild(document.createElement('dialog'))
  dialog.open = true
  expect(command('삼성전자 보여줘', action)).toEqual({ status: 'failed', message: '주문 확인 창을 닫은 뒤 다시 말씀해 주세요.' })
  expect(apply).not.toHaveBeenCalled()
  expect(usedToday()).toBe(0)
  expect(undoButton()).toBeUndefined()

  dialog.open = false
  act(() => { command('삼성전자 보여줘', action) })
  expect(apply).toHaveBeenCalledExactlyOnceWith({ symbol: '005930' })
  expect(usedToday()).toBe(1)
})

it('음성 막대에서 종목 변경을 되돌려도 마이크 세션이 유지된다', () => {
  const { command } = vi.mocked(startLive).mock.calls[0][0]
  expect(undoButton()).toBeUndefined()
  act(() => { command('삼성전자 보여줘', action) })
  act(() => undoButton()!.click())
  expect(apply).toHaveBeenLastCalledWith({ symbol: '000660' })
  expect(undoButton()).toBeUndefined()
  expect(document.querySelector('.voice-bar [role="status"]')?.textContent).toContain('되돌렸어요')
  expect(stop).not.toHaveBeenCalled()
  expect(startLive).toHaveBeenCalledOnce()
})

/** 실전 주문 서버 흉내. 어떤 요청도 밖으로 나가지 않는다 */
function fakeServer(permitted = true) {
  setOrderQuote({ symbol: '005930', venue: 'KRX', block: '' })
  const posts: string[] = []
  const data = (value: unknown) => new Response(JSON.stringify({ data: value }))
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.startsWith('/api/trading/status?')) {
      const query = new URLSearchParams(url.split('?')[1])
      return data({ mode: 'LIVE', accountId: 7, accountConnected: true, orderEnabled: true, orderLocked: false, reason: 'READY',
        instrument: { symbol: query.get('symbol'), venue: query.get('venue'), permitted, maxQuantity: permitted ? 10 : 0 } })
    }
    if (url === '/api/trading/status') return data({ mode: 'LIVE', accountId: 7, accountConnected: true, orderEnabled: true, orderLocked: false, executionFeedConnected: true, reason: 'READY' })
    if (url.includes('/order-capacity')) return data({ buyableAmountKrw: 1_000_000, sellableQuantity: 3 })
    if (!init?.body) throw new Error('부르면 안 되는 주소: ' + url)
    posts.push(url)
    const body = JSON.parse(String(init.body))
    const review = body.review ?? { id: 'o' + posts.length, accountId: 7, terms: body, riskPrice: body.limitPrice, expiresAt: '2030-01-01T00:00:00Z', estimatedPrice: body.limitPrice, expectedAmount: body.limitPrice * body.quantity, projectedWeightPercent: null }
    return data({ review, state: body.confirmed ? 'OPEN' : 'DRAFT' })
  }))
  return posts
}

const said = '삼성전자 한 주를 주당 십오만 원에 지정가로 매수해 줘'
const spoken = (id: string, params: object = {}): AgentResponse => ({
  request_id: id, status: 'success', answer: '삼성전자 1주 주당 150,000원 지정가 조건을 확인해 주세요.',
  action: { type: 'open_order_review', params: { symbol: '005930', side: 'BUY', quantity: 1, order_type: 'LIMIT', limit_price: 150_000, ...params } },
})
async function order(id: string, params?: object, text = said) {
  const ui = vi.mocked(startLive).mock.calls[0][0]
  let result: ScreenResult = { status: 'skipped' }
  await act(async () => {
    ui.started(id)
    result = await ui.order(spoken(id, params), text)
  })
  return result as ScreenResult
}
const speak = async (id: string, params?: object, text = said) => {
  const result = await order(id, params, text)
  return result.status === 'skipped' ? null : result.message
}
const DRAFTS = '/api/accounts/7/live-orders/drafts'

describe('음성 주문', () => {
  beforeEach(() => rememberStockView({ symbol: '000660', venue: 'KRX' }))
  afterEach(() => {
    resetReview()
    forgetCapacity()
    setOrderWriting(false)
    setOrderFill(undefined)
    currentOrders().forEach(order => removeOrder(order.view.id))
  })

  it('말한 문장과 함께 확인 창까지만 열고, 확인 창에서 누를 때만 한 번 보낸다', async () => {
    const posts = fakeServer()
    expect(await speak('v1')).toContain('확인해 주세요')
    expect(posts).toEqual([DRAFTS])
    expect(reviewState().review).toMatchObject({ said, draft: { live: { terms: { symbol: '005930', venue: 'KRX', side: 'BUY', quantity: 1, limitPrice: 150_000 } } } })
    expect(stockView().symbol).toBe('005930')
    expect(orderFill()).toMatchObject({ symbol: '005930', side: 'BUY', quantity: 1, limitPrice: 150_000 })
    // 마이크 막대는 그대로 둔다
    expect(document.querySelector('.voice-bar')).not.toBeNull()
    expect(stop).not.toHaveBeenCalled()
    await Promise.all([confirmReview(), confirmReview()])
    expect(posts).toEqual([DRAFTS, '/api/accounts/7/live-orders/o1/submit'])
  })

  it('같은 종목에서 거래소를 바꾸면 음성으로 채운 값과 확인 창을 함께 닫는다', async () => {
    const posts = fakeServer()
    await speak('voice-venue')
    expect(reviewState().review?.said).toBe(said)
    expect(orderFill()).toMatchObject({ venue: 'KRX', limitPrice: 150_000, quantity: 1 })
    rememberStockView({ venue: 'NXT' })
    dropOtherDraft('005930', 'NXT')
    expect(reviewState().review).toBeNull()
    expect(orderFill()).toBeUndefined()
    expect(posts).toEqual([DRAFTS])
  })

  it.each([[true, 1], [false, 150_000]] as const)('종목 권한 %s, 가격 %s이면 초안 요청을 하지 않는다', async (permitted, price) => {
    const posts = fakeServer(permitted)
    await speak('denied-' + price, { limit_price: price })
    expect(reviewState().review).toBeNull()
    expect(posts).toEqual([])
  })

  it('매도도 말한 방향 그대로 연다', async () => {
    fakeServer()
    await speak('v2', { side: 'SELL' }, '매도해 줘')
    expect(reviewState().review).toMatchObject({ said: '매도해 줘', draft: { terms: { side: 'SELL' } } })
  })

  it.each([
    ['시장가', { order_type: 'MARKET', limit_price: null }, '시장가'],
    ['수량이 없는', { quantity: null }, '읽지 못해'],
    ['팔 수량을 넘는', { side: 'SELL', quantity: 4 }, '팔 수 있는 수량은 3주'],
  ])('%s 주문은 초안을 만들지 않고 까닭을 읽어 준다', async (name, params, reason) => {
    const posts = fakeServer()
    expect(await speak('bad-' + name, params)).toContain(reason)
    expect(posts).toEqual([])
    expect(reviewState().review).toBeNull()
  })

  it('팔 수 있는 수량은 화면에만 보이고 AI 서버로 보낼 말에는 넣지 않는다', async () => {
    fakeServer()
    const result = await order('private', { side: 'SELL', quantity: 4 })
    expect(result).toMatchObject({ status: 'failed', message: '팔 수 있는 수량은 3주예요.', spoken: '주문 확인을 열지 못했어요. 까닭은 화면에 적어 두었어요.' })
  })

  it('초안을 만드는 동안 취소하면 확인 창이 뒤늦게 열리지 않고, 이미 열린 창은 그대로 둔다', async () => {
    fakeServer()
    const quick = vi.mocked(fetch).getMockImplementation()!
    let arrive = () => {}
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (String(url) === DRAFTS) await new Promise<void>(resolve => { arrive = resolve })
      return quick(url, init)
    })
    const ui = vi.mocked(startLive).mock.calls[0][0]
    let late: Promise<ScreenResult> | undefined
    await act(async () => {
      ui.started('late')
      late = ui.order(spoken('late'), said)
      await vi.waitFor(() => expect(reviewState().busy).toBe('draft'))
      await new Promise(resolve => setTimeout(resolve))
      dropRequest('late')
      arrive()
      await late
    })
    expect(await late).toEqual({ status: 'skipped' })
    expect(reviewState()).toMatchObject({ busy: null, review: null })

    vi.mocked(fetch).mockImplementation(quick)
    expect(await order('shown')).toMatchObject({ status: 'applied' })
    dropRequest('shown')
    expect(reviewState().review?.draft.terms.quantity).toBe(1)
  })

  it('확인 창이 떠 있으면 그 주문을 바꾸지 않는다', async () => {
    const posts = fakeServer()
    await speak('v3')
    const dialog = document.body.appendChild(document.createElement('dialog'))
    dialog.open = true
    expect(await speak('v4', { quantity: 9 })).toContain('확인 창을 닫은 뒤')
    expect(reviewState().review?.draft.terms.quantity).toBe(1)
    expect(posts).toEqual([DRAFTS])
  })

  it('직접 적던 주문이나 직접 연 확인은 음성으로 덮어쓰지 않는다', async () => {
    const posts = fakeServer()
    setOrderWriting(true)
    expect(await speak('v5')).toContain('직접 적던 주문')
    expect(stockView().symbol).toBe('000660')
    expect(orderFill()).toBeUndefined()
    setOrderWriting(false)

    setOrderQuote({ symbol: '000660', venue: 'KRX', block: '' })
    await startOrderReview({ symbol: '000660', venue: 'KRX', side: 'BUY', quantity: 2, orderType: 'LIMIT', limitPrice: 180_000 }, 'SK하이닉스')
    expect(await speak('v6')).toContain('직접 주문을 확인하는 중')
    expect(reviewState().review).toMatchObject({ said: undefined, draft: { terms: { symbol: '000660', quantity: 2 } } })
    expect(posts).toEqual([DRAFTS])
  })

  it('보던 시장이 NXT면 NXT로, 통합 시세면 KRX로 연다', async () => {
    fakeServer()
    rememberStockView({ venue: 'NXT' })
    setOrderQuote({ symbol: '005930', venue: 'NXT', block: '' })
    await speak('v7')
    expect(reviewState().review?.draft.live.terms.venue).toBe('NXT')
    resetReview()
    rememberStockView({ venue: 'INTEGRATED' })
    setOrderQuote({ symbol: '005930', venue: 'KRX', block: '' })
    await speak('v8')
    expect(reviewState().review?.draft.live.terms.venue).toBe('KRX')
    expect(stockView().venue).toBe('KRX')
  })
})

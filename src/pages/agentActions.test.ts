import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cancelRequests, handleResponse, trackRequest } from '../features/agent/actions'
import type { AgentResponse } from '../features/agent/api'
import { forgetCapacity } from '../features/order/live'
import { setOrderQuote } from '../features/order/quote'
import { cancelReview, resetReview, reviewState, startOrderReview, type ReviewParams } from '../features/order/review'
import { stocksAnswer } from '../features/stock/testData'
import './agentActions'
import { orderFill, rememberStockView, setOrderFill, stockView } from './stockView'

const hynix: ReviewParams = { symbol: '000660', venue: 'KRX', side: 'BUY', quantity: 1, orderType: 'LIMIT', limitPrice: 180_000 }

const answer = (id: string): AgentResponse => ({
  request_id: id,
  status: 'success',
  answer: '삼성전자 2주 매수 조건을 확인해 주세요.',
  action: { type: 'open_order_review', params: { symbol: '005930', side: 'BUY', quantity: 2, order_type: 'LIMIT', limit_price: 72_000 } },
})

/** 초안만 만드는 흉내 서버. release를 부를 때까지 답을 붙잡는다 */
function fakeServer() {
  const calls: string[] = []
  let release = () => {}
  const gate = new Promise<void>((resolve) => (release = resolve))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const data = (value: unknown) => new Response(JSON.stringify({ data: value }))
      // 상태와 가능 금액은 바로 답하고 세지 않는다. 붙잡고 세는 것은 초안이다
      if (url.startsWith('/api/trading/status')) return data({ mode: 'LIVE', accountId: 7, accountConnected: true, orderEnabled: true, orderLocked: false, executionFeedConnected: true, reason: 'READY' })
      if (url.includes('/order-capacity')) return data({ buyableAmountKrw: 10_000_000, sellableQuantity: 0 })
      if (url.startsWith('/api/stocks?')) return data(stocksAnswer(url))
      calls.push(url)
      const terms = JSON.parse(String(init?.body))
      const review = { id: `o${calls.length}`, accountId: 7, terms, riskPrice: terms.limitPrice, expiresAt: '2030-01-01T00:00:00Z', estimatedPrice: null, expectedAmount: null, projectedWeightPercent: null }
      await gate
      return data({ review, state: 'DRAFT' })
    }),
  )
  return { calls, release: () => release() }
}

beforeEach(() => {
  vi.stubGlobal('location', { hash: '' })
  rememberStockView({ symbol: '000660' })
  setOrderQuote({ symbol: '000660', venue: 'KRX', block: '' })
})

afterEach(() => {
  cancelRequests()
  resetReview()
  forgetCapacity()
  setOrderFill(undefined)
  vi.unstubAllGlobals()
  vi.stubGlobal('location', { hash: '' })
})

describe('직접 시작한 주문과 AI 주문', () => {
  it('직접 확인을 시작하면, 늦게 온 AI 주문은 종목·입력값·초안을 바꾸지 않는다', async () => {
    const server = fakeServer()
    trackRequest('late')
    const mine = startOrderReview(hynix, 'SK하이닉스')
    server.release()
    await mine
    const draft = reviewState().review?.draft.id

    expect(await handleResponse(answer('late'), '삼전 10주 사줘')).toMatchObject({ kind: 'failed' })
    expect(stockView().symbol).toBe('000660')
    expect(orderFill()).toBeUndefined()
    expect(reviewState().review?.draft.id).toBe(draft)
    expect(server.calls).toHaveLength(1)
  })

  it('직접 만들던 초안은 새 말을 해도 멈추지 않는다', async () => {
    const server = fakeServer()
    const mine = startOrderReview(hynix, 'SK하이닉스')
    cancelRequests()
    server.release()
    expect(await mine).toEqual({ ok: true })
    expect(reviewState().review?.draft.terms.symbol).toBe('000660')
  })

  it('AI가 만들던 초안은 새 말이 오면 버린다', async () => {
    const server = fakeServer()
    setOrderQuote({ symbol: '005930', venue: 'KRX', block: '' })
    trackRequest('old')
    const running = handleResponse(answer('old'), '삼전 10주 사줘')
    cancelRequests()
    server.release()
    expect(await running).toEqual({ kind: 'skipped' })
    expect(reviewState().review).toBeNull()
  })

  it('새 요청이 되묻기로 끝나도, 앞 요청이 만들던 초안은 뒤늦게 뜨지 않는다', async () => {
    const server = fakeServer()
    setOrderQuote({ symbol: '005930', venue: 'KRX', block: '' })
    trackRequest('first')
    const running = handleResponse(answer('first'), '삼전 10주 사줘')
    // 음성 순서: 취소를 따로 부르지 않고 다음 요청을 적는다
    trackRequest('second')
    await handleResponse({ request_id: 'second', status: 'needs_clarification', answer: '몇 주를 살까요?', action: null }, '삼전 10주 사줘')
    server.release()
    expect(await running).toEqual({ kind: 'skipped' })
    expect(reviewState()).toMatchObject({ review: null, busy: null })
  })

  it('직접 만들던 초안은 새 AI 요청을 적어도 남는다', async () => {
    const server = fakeServer()
    const mine = startOrderReview(hynix, 'SK하이닉스')
    trackRequest('next')
    server.release()
    expect(await mine).toEqual({ ok: true })
    expect(reviewState().review?.draft.terms.symbol).toBe('000660')
  })

  it('직접 만들던 초안이 있을 때 부탁한 AI 주문은, 뒤늦게 와도 확인 창을 바꾸지 않는다', async () => {
    const server = fakeServer()
    const mine = startOrderReview(hynix, 'SK하이닉스')
    trackRequest('during')
    server.release()
    await mine
    const draft = reviewState().review?.draft.id

    expect(await handleResponse(answer('during'), '삼전 10주 사줘')).toMatchObject({ kind: 'failed' })
    expect(stockView().symbol).toBe('000660')
    expect(orderFill()).toBeUndefined()
    expect(reviewState().review?.draft.id).toBe(draft)
    expect(server.calls).toHaveLength(1)

    // 확인 창을 닫고 새로 부탁하면 연다
    cancelReview()
    setOrderQuote({ symbol: '005930', venue: 'KRX', block: '' })
    trackRequest('after')
    expect(await handleResponse(answer('after'), '삼전 10주 사줘')).toEqual({ kind: 'done' })
    expect(reviewState().review?.draft.terms.symbol).toBe('005930')
  })

  const other = (id: string, symbol: string): AgentResponse => {
    const got = answer(id)
    return { ...got, action: { ...got.action!, params: { ...(got.action!.params as object), symbol } } }
  }

  it('서버의 종목 목록에서 이름을 찾아 연다. 없는 종목이면 아무것도 바꾸지 않는다', async () => {
    const server = fakeServer()
    server.release()
    trackRequest('missing-stock')
    expect(await handleResponse(other('missing-stock', '999999'), '1주 사줘')).toMatchObject({ kind: 'failed', message: expect.stringContaining('찾지 못해') })
    expect(stockView().symbol).toBe('000660')
    trackRequest('other-stock-no-quote')
    expect(await handleResponse(other('other-stock-no-quote', '010140'), '1주 사줘')).toMatchObject({ kind: 'failed', message: expect.stringContaining('시세') })
    // 종목 창은 먼저 열리지만 이전 시세로는 확인 창이 열리지 않는다.
    expect(stockView().symbol).toBe('010140')
    expect(reviewState().review).toBeNull()
    setOrderQuote({ symbol: '010140', venue: 'KRX', block: '' })
    trackRequest('other-stock')
    expect(await handleResponse(other('other-stock', '010140'), '1주 사줘')).toEqual({ kind: 'done' })
    expect(reviewState().review).toMatchObject({ name: '삼성중공업', draft: { terms: { symbol: '010140' } } })
    expect(stockView().symbol).toBe('010140')
  })

  it('이름을 찾는 사이에 새로 말하면 옛 요청은 종목을 바꾸지 않는다', async () => {
    const server = fakeServer()
    server.release()
    trackRequest('slow')
    const running = handleResponse(other('slow', '0001A0'), '1주 사줘')
    trackRequest('newer')
    expect(await running).toEqual({ kind: 'skipped' })
    expect(stockView().symbol).toBe('000660')
    expect(reviewState()).toMatchObject({ review: null, busy: null })
  })

  it('직접 확인한 뒤에 새로 부탁한 AI 주문은 연다', async () => {
    const server = fakeServer()
    server.release()
    await startOrderReview(hynix, 'SK하이닉스')
    cancelReview()
    setOrderQuote({ symbol: '005930', venue: 'KRX', block: '' })
    trackRequest('next-again')
    expect(await handleResponse(answer('next-again'), '삼전 10주 사줘')).toEqual({ kind: 'done' })
    expect(reviewState().review?.draft.terms).toMatchObject({ symbol: '005930', quantity: 2 })
  })
})

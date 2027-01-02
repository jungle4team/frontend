import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchQuote, knownQuote, loadQuotes } from './quotes'

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const serve = (answer: (url: string) => Response) => {
  const fetch = vi.fn(async (url: string) => answer(url))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

afterEach(() => vi.unstubAllGlobals())

describe('fetchQuote', () => {
  it('등락률로 전일 종가를 센다', async () => {
    const fetch = serve(() => reply({ data: { price: 71_400, changePercent: 2 } }))
    expect(await fetchQuote('005930', 'NXT')).toEqual({ kind: 'real', quote: { price: 71_400, prevClose: 70_000 } })
    expect(fetch.mock.calls[0][0]).toBe('/api/stocks/005930/quotes?venue=NXT')
  })

  it('알려야 하는 상태만 표시로 옮긴다', async () => {
    serve(() => reply({ data: { price: 1_000, changePercent: 0, temporarilyHalted: true, managed: true, marketWarning: 'WARNING' } }))
    expect(await fetchQuote('005930', 'KRX')).toMatchObject({ quote: { flags: ['거래 일시정지', '관리종목', '투자경고'] } })
    serve(() => reply({ data: { price: 1_000, changePercent: 0, temporarilyHalted: false, managed: null, marketWarning: 'NONE' } }))
    expect(await fetchQuote('005930', 'KRX')).toEqual({ kind: 'real', quote: { price: 1_000, prevClose: 1_000 } })
    serve(() => reply({ data: { price: 1_000, changePercent: 0, marketWarning: 'UNKNOWN' } }))
    expect(await fetchQuote('005930', 'KRX')).toMatchObject({ quote: { flags: ['시장경고 확인 필요'] } })
  })

  it('권한이 없는 것, 값이 없는 것, 실패를 가른다', async () => {
    serve(() => reply({}, 401))
    expect(await fetchQuote('005930', 'KRX')).toEqual({ kind: 'none', denied: true })
    serve(() => reply({}, 404))
    expect(await fetchQuote('005930', 'KRX')).toEqual({ kind: 'none', denied: false })
    serve(() => reply({ status: 503, code: 'SERVICE_UNAVAILABLE', message: '' }, 503))
    expect(await fetchQuote('005930', 'KRX')).toEqual({ kind: 'failed' })
    serve(() => reply({ data: { price: 71_400, changePercent: null } }))
    expect(await fetchQuote('005930', 'KRX')).toEqual({ kind: 'failed' })
  })
})

describe('loadQuotes', () => {
  const good = () => reply({ data: { price: 100_000, changePercent: 0 } })

  it('못 받은 종목은 비워 둔다', async () => {
    serve((url) => (url.includes('000660') ? reply({}, 502) : good()))
    expect(await loadQuotes(1, ['005930', '000660'], 'KRX')).toEqual({ denied: false, bySymbol: { '005930': { price: 100_000, prevClose: 100_000 } } })
  })

  it('로그인이 끝났으면 더 부르지 않는다', async () => {
    const fetch = serve(() => reply({}, 401))
    expect(await loadQuotes(2, ['005930', '000660'], 'KRX')).toEqual({ denied: true, bySymbol: {} })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('값이 없는 종목은 비운다', async () => {
    serve(() => reply({}, 404))
    expect(await loadQuotes(3, ['005930', '000660'], 'KRX')).toEqual({ denied: false, bySymbol: {} })
    serve((url) => (url.includes('000660') ? reply({}, 404) : good()))
    expect(await loadQuotes(4, ['005930', '000660'], 'KRX')).toEqual({ denied: false, bySymbol: { '005930': { price: 100_000, prevClose: 100_000 } } })
    expect(knownQuote(4, '005930')?.quote.price).toBe(100_000)
    expect(knownQuote(4, '000660')).toBeUndefined()
    expect(knownQuote(99, '005930')).toBeUndefined()
  })

  it('방금 받은 값은 다시 부르지 않는다', async () => {
    const fetch = serve(good)
    await loadQuotes(5, ['005930'], 'KRX')
    await loadQuotes(5, ['005930'], 'KRX')
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})

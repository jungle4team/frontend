import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { catalogState, findStock, isSymbol, learnStocks, listed, loadCatalog, searchCatalog, setCatalog, stockName } from './catalog'
import { STOCKS, stocksAnswer } from './testData'

const serve = (answer: (url: string) => unknown) => {
  const fetch = vi.fn(async (url: string) => new Response(JSON.stringify({ data: answer(url) })))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

/** 받기에 실패한 상태로 되돌린다 */
async function forget() {
  setCatalog([])
  vi.resetModules()
}

afterEach(() => vi.unstubAllGlobals())

describe('종목 목록 받기', () => {
  it('두 시장을 끝까지 받고, 같은 때 여러 번 불러도 한 번만 받는다', async () => {
    await forget()
    const fresh = await import('./catalog')
    const many = Array.from({ length: 730 }, (_, i) => ({ ...STOCKS[0], id: i + 1, symbol: String(100_000 + i), name: `종목${i}` }))
    const fetch = serve((url) => {
      const query = new URL(url, 'http://test').searchParams
      const from = Number(query.get('offset'))
      return query.get('market') === 'KOSPI' ? many.slice(from, from + 100) : stocksAnswer(url)
    })
    expect(await Promise.all([fresh.findStock('100729'), fresh.findStock('247540')])).toEqual(['종목729', '에코프로비엠'])
    expect(fresh.catalogState()).toBe('ready')
    const calls = fetch.mock.calls.length
    await fresh.loadCatalog()
    expect(fetch).toHaveBeenCalledTimes(calls)
    expect(new Set(fetch.mock.calls.map(([url]) => url)).size).toBe(calls)
  })

  it('한 쪽이라도 못 받으면 실패로 두고, 다시 부르면 새로 받는다', async () => {
    vi.resetModules()
    const fresh = await import('./catalog')
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))))
    await fresh.loadCatalog()
    expect([fresh.catalogState(), fresh.stockName('005930')]).toEqual(['failed', '005930'])
    serve(stocksAnswer)
    await fresh.loadCatalog()
    expect([fresh.catalogState(), fresh.stockName('005930')]).toEqual(['ready', '삼성전자'])
  })
})

describe('종목 이름', () => {
  beforeEach(() => setCatalog(STOCKS))

  it('종목 코드는 숫자와 영문 대문자 6자리다', () => {
    expect(['005930', '010140', '0001A0'].every(isSymbol)).toBe(true)
    expect(['5930', '0001a0', '005930 ', '', null, 5930].some(isSymbol)).toBe(false)
  })

  it('모르는 이름은 코드로 보이고, 계좌에서 알게 되면 그 이름을 쓴다', () => {
    expect(stockName('123450')).toBe('123450')
    learnStocks([{ symbol: '123450', name: '새 종목' }])
    expect(stockName('123450')).toBe('새 종목')
    expect(listed('123450')).toBeUndefined()
  })

  it('코드가 똑같은 것만 찾은 것으로 본다', async () => {
    const fetch = serve(() => [])
    expect(catalogState()).toBe('ready')
    await loadCatalog()
    expect(await findStock('010140')).toBe('삼성중공업')
    expect(await findStock('777777')).toBeUndefined()
    expect(await findStock('삼성')).toBeUndefined()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('이름과 코드로 찾고, 똑같은 이름과 보통주를 앞에 둔다', () => {
    const names = (query: string) => searchCatalog(query).map((stock) => stock.name)
    expect(names('삼성전자')).toEqual(['삼성전자', '삼성전자우'])
    expect(names('에코프로')).toEqual(['에코프로', '에코프로비엠'])
    expect(names('0101')).toEqual(['삼성중공업'])
    expect(names('kodex200')).toEqual(['KODEX 200'])
    expect(names('  ')).toEqual([])
    expect(searchCatalog('삼성', 2)).toHaveLength(2)
  })
})

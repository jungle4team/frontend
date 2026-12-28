import { afterEach, describe, expect, it, vi } from 'vitest'
import { searchStocks, splitFound, type FoundStock } from './search'

const found = (symbol: string, name: string): FoundStock => ({ symbol, name, market: 'KOSPI', stockType: 'COMMON', sector: null })

afterEach(() => vi.unstubAllGlobals())

describe('searchStocks', () => {
  it('검색어를 주소에 실어 보내고 data를 돌려준다', async () => {
    const fetch = vi.fn(async (url: string) => new Response(JSON.stringify({ data: [found('005935', url)] })))
    vi.stubGlobal('fetch', fetch)
    const result = await searchStocks('삼성 전자&x=1')
    expect(fetch.mock.calls[0][0]).toBe(`/api/stocks?${new URLSearchParams({ query: '삼성 전자&x=1', limit: '20' })}`)
    expect(result).toMatchObject({ ok: true, data: [{ symbol: '005935' }] })
  })

  it.each([
    [503, '{"code":"SERVICE_UNAVAILABLE","message":"준비 중"}'],
    [500, ''],
  ])('%i 응답은 실패로 돌려준다', async (status, body) => {
    vi.stubGlobal('fetch', async () => new Response(body, { status }))
    expect(await searchStocks('삼성')).toMatchObject({ ok: false, error: { status } })
  })
})

describe('splitFound', () => {
  const rows = [{ symbol: '005930' }, { symbol: '000660' }]

  it('화면에 있는 종목은 시세 줄에 더하고 없는 종목은 따로 둔다', () => {
    const result = splitFound([], rows, [found('005930', '삼성전자'), found('005935', '삼성전자우')])
    expect(result.rows).toEqual([rows[0]])
    expect(result.others.map((stock) => stock.symbol)).toEqual(['005935'])
  })

  it('이미 보이는 종목은 두 번 넣지 않는다', () => {
    expect(splitFound([rows[0]], rows, [found('005930', '삼성전자')]).rows).toEqual([rows[0]])
  })
})

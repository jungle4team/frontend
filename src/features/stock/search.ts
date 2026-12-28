import { useEffect, useState } from 'react'
import { readApiResponse } from '../../shared/api/response'
import type { Stock } from './types'

/** GET /api/stocks의 한 줄(backend docs/stocks.md). 검색 응답에는 시세가 없다 */
export type FoundStock = Stock & {
  stockType: 'COMMON' | 'PREFERRED' | 'ETF' | 'REIT' | 'OTHER'
  sector: { code: string; name: string } | null
}

export type Search = { state: 'idle' | 'loading' | 'done' | 'failed'; stocks: FoundStock[] }

const NONE: FoundStock[] = []
/** 글자를 칠 때마다 부르지 않고 잠깐 멈추면 부른다 */
const WAIT = 250

export async function searchStocks(query: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ query, limit: '20' })
  return readApiResponse<FoundStock[]>(await fetch(`/api/stocks?${params}`, { signal }))
}

export function useStockSearch(query: string): Search {
  const text = query.trim().slice(0, 100)
  const [result, setResult] = useState<Search & { text: string }>({ text: '', state: 'idle', stocks: NONE })

  useEffect(() => {
    if (!text) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      const found = await searchStocks(text, controller.signal).catch(() => undefined)
      if (controller.signal.aborted) return
      const stocks = found?.ok && Array.isArray(found.data) ? found.data : null
      setResult({ text, state: stocks ? 'done' : 'failed', stocks: stocks ?? NONE })
    }, WAIT)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [text])

  if (!text) return { state: 'idle', stocks: NONE }
  return result.text === text ? result : { state: 'loading', stocks: NONE }
}

/** 화면에 있는 종목은 시세 줄에 합치고, 나머지는 시세 없이 따로 보여 준다 */
export function splitFound<T extends { symbol: string }>(shown: T[], all: T[], found: FoundStock[]) {
  const bySymbol = new Map(all.map((row) => [row.symbol, row]))
  const listed = new Set(shown.map((row) => row.symbol))
  const added = found.flatMap(({ symbol }) => (listed.has(symbol) ? [] : (bySymbol.get(symbol) ?? [])))
  return { rows: [...shown, ...added], others: found.filter((stock) => !bySymbol.has(stock.symbol)) }
}

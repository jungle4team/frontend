// 종목 목록. 백엔드 종목 마스터(backend docs/stocks.md)를 로그인한 뒤 한 번 받아 검색, 음성, 이름 표시에 같이 쓴다.
// 화면에 종목을 적어 두지 않는다. 목록에 없는 코드는 다른 종목으로 바꾸지 않고 코드 그대로 보인다
import { useEffect, useSyncExternalStore } from 'react'
import { readApiResponse } from '../../shared/api/response'
import { createStore } from '../../shared/store'
import type { Stock } from './types'

/** GET /api/stocks의 한 줄. 시세는 없다 */
export type Listed = Stock & {
  id: number
  stockType: 'COMMON' | 'PREFERRED' | 'ETF' | 'REIT' | 'OTHER'
  sector: { code: string; name: string } | null
}

export type Catalog = { state: 'idle' | 'loading' | 'ready' | 'failed'; stocks: Listed[]; bySymbol: ReadonlyMap<string, Listed> }

/** 국내 종목 코드 6자리. 영문이 섞인 코드(0001A0)도 있다 */
export const isSymbol = (value: unknown): value is string => typeof value === 'string' && /^[0-9A-Z]{6}$/.test(value)

const EMPTY: Catalog = { state: 'idle', stocks: [], bySymbol: new Map() }
const store = createStore<Catalog>(() => EMPTY)
export const useCatalog = () => useSyncExternalStore(store.subscribe, store.get, store.get)
export const catalogState = () => store.get().state

/** 목록을 통째로 바꾼다. 받은 뒤와 테스트에서만 쓴다 */
export function setCatalog(stocks: Listed[]) {
  store.set({ state: 'ready', stocks, bySymbol: new Map(stocks.map((stock) => [stock.symbol, stock])) })
}

/** 서버가 한 번에 주는 최대 줄 수와, 함께 물어볼 쪽 수 */
const PAGE = 100
const TOGETHER = 6

async function readPage(market: Stock['market'], offset: number): Promise<Listed[]> {
  const params = new URLSearchParams({ market, limit: String(PAGE), offset: String(offset) })
  const result = await readApiResponse<Listed[]>(await fetch(`/api/stocks?${params}`, { signal: AbortSignal.timeout(20_000) }))
  if (!result.ok || !Array.isArray(result.data)) throw new Error('종목 목록을 받지 못했다')
  return result.data.filter((stock) => isSymbol(stock?.symbol) && typeof stock.name === 'string' && Number.isSafeInteger(stock.id))
}

async function readMarket(market: Stock['market']): Promise<Listed[]> {
  const stocks: Listed[] = []
  for (let at = 0; ; at += PAGE * TOGETHER) {
    const pages = await Promise.all(Array.from({ length: TOGETHER }, (_, i) => readPage(market, at + i * PAGE)))
    stocks.push(...pages.flat())
    if (pages.at(-1)!.length < PAGE) return stocks
  }
}

let running: Promise<void> | undefined

/** 한 번만 받는다. 실패했으면 다시 부를 때 새로 받는다 */
export function loadCatalog(): Promise<void> {
  if (store.get().state === 'ready') return Promise.resolve()
  return (running ??= (async () => {
    store.set({ ...EMPTY, state: 'loading' })
    try {
      const stocks = (await Promise.all([readMarket('KOSPI'), readMarket('KOSDAQ')])).flat()
      if (!stocks.length) throw new Error('종목 목록이 비어 있다')
      setCatalog(stocks)
    } catch {
      store.set({ ...EMPTY, state: 'failed' })
    } finally {
      running = undefined
    }
  })())
}

/** 계좌에서만 알게 된 이름. 상장 목록에 없는 보유 종목(거래 정지 뒤 상장 폐지 등)에 쓴다 */
const extra = new Map<string, string>()
export function learnStocks(stocks: { symbol: string; name: string }[]) {
  for (const { symbol, name } of stocks) if (isSymbol(symbol) && name) extra.set(symbol, name)
}

export const allStocks = () => store.get().stocks
export const listed = (symbol: string) => store.get().bySymbol.get(symbol)

/** 이름을 모르면 코드를 돌려준다 */
export const stockName = (symbol: string) => listed(symbol)?.name ?? extra.get(symbol) ?? symbol

/** 목록을 받은 뒤 이름을 찾는다. 없는 종목이거나 목록을 못 받았으면 undefined */
export async function findStock(symbol: string): Promise<string | undefined> {
  if (!isSymbol(symbol)) return undefined
  if (!listed(symbol)) await loadCatalog()
  return listed(symbol)?.name ?? extra.get(symbol)
}

/** 종목 이름을 읽는 함수. 목록을 받으면 다시 그린다 */
export function useStockNames(): (symbol: string) => string {
  useCatalog()
  return stockName
}

/** 로그인했으면 목록을 받아 둔다 */
export function useLoadCatalog(member: boolean) {
  useEffect(() => {
    if (member) void loadCatalog()
  }, [member])
}

const flat = (text: string) => text.toLowerCase().replace(/\s+/g, '')
const TYPE_ORDER = { COMMON: 0, PREFERRED: 1, REIT: 2, ETF: 3, OTHER: 4 }

/** 이름이나 코드로 찾는다. 똑같은 것, 그 글로 시작하는 것, 들어 있는 것 순이고 보통주가 먼저다 */
export function searchCatalog(query: string, limit = 30): Listed[] {
  const key = flat(query)
  if (!key) return []
  const hits: [score: number, stock: Listed][] = []
  for (const stock of store.get().stocks) {
    const name = flat(stock.name)
    const code = stock.symbol.toLowerCase()
    if (!name.includes(key) && !code.startsWith(key)) continue
    const near = name === key || code === key ? 0 : name.startsWith(key) ? 1 : 2
    hits.push([near * 10 + (TYPE_ORDER[stock.stockType] ?? 4) + name.length / 100, stock])
  }
  return hits.sort((a, b) => a[0] - b[0]).slice(0, limit).map(([, stock]) => stock)
}

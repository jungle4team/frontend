// 순위표의 한 줄을 만들고, 거르고, 늘어놓는다
import { formatNumber } from '../../shared/format'
import { rsi } from '../chart/indicators'
import { dailyBars, STOCKS } from '../stock/mock'
import type { Stock } from '../stock/types'
import { FUNDAMENTALS } from './mock'

export type Row = Stock & {
  sector: string
  price: number
  prevClose: number
  changePct: number
  volume: number
  /** 거래대금, 억 원 */
  valueEok: number
  /** 시가총액, 억 원 */
  capEok: number
  per: number | null
  pbr: number
  dividendPct: number
  foreignEok: number
  rsi: number | null
  /** 20일 평균을 100으로 본 지금 값 */
  ma20Pct: number
  /** 52주 최고를 100으로 본 지금 값 */
  high52Pct: number
  /** 최근 30일 종가 */
  closes: number[]
}

export type Market = 'all' | Stock['market']
export type SortKey = 'name' | 'price' | 'changePct' | 'valueEok' | 'volume' | 'capEok' | 'per' | 'pbr' | 'high52Pct' | 'dividendPct' | 'foreignEok' | 'rsi' | 'ma20Pct'

/** 처음 누르면 작은 것부터 보이는 칸 */
export const LOW_FIRST = new Set<SortKey>(['name', 'per', 'pbr', 'rsi'])

export function allRows(): Row[] {
  return STOCKS.map(({ symbol, name, market, sector }) => {
    const bars = dailyBars(symbol)
    const closes = bars.map((bar) => bar.close)
    const today = bars.at(-1)!
    const prevClose = closes.at(-2)!
    const [shares, per, pbr, dividendPct, foreignEok] = FUNDAMENTALS[symbol]
    const average20 = closes.slice(-20).reduce((sum, close) => sum + close, 0) / 20
    return {
      symbol,
      name,
      market,
      sector,
      price: today.close,
      prevClose,
      changePct: (today.close / prevClose - 1) * 100,
      volume: today.volume,
      valueEok: (today.close * today.volume) / 1e8,
      capEok: shares * today.close, // 억 주 × 원 = 억 원
      per,
      pbr,
      dividendPct,
      foreignEok,
      rsi: rsi(closes).value.at(-1) ?? null,
      ma20Pct: (today.close / average20) * 100,
      high52Pct: (today.close / Math.max(...bars.map((bar) => bar.high))) * 100,
      closes: closes.slice(-30),
    }
  })
}

/** 값이 없는 종목은 어느 쪽으로 늘어놓아도 맨 뒤 */
export function sortRows(rows: Row[], key: SortKey, descending: boolean): Row[] {
  const sign = descending ? -1 : 1
  return [...rows].sort((a, b) => {
    const x = a[key]
    const y = b[key]
    if (x === null || y === null) return Number(x === null) - Number(y === null)
    return (typeof x === 'string' ? x.localeCompare(y as string, 'ko') : x - (y as number)) * sign
  })
}

/** 찾는 글이 있으면 다른 조건은 보지 않는다 */
export function filterRows(rows: Row[], { market = 'all' as Market, sector = null as string | null, query = '' }): Row[] {
  const text = query.trim().toLowerCase()
  if (text) return rows.filter((row) => row.name.toLowerCase().includes(text) || row.symbol.includes(text))
  return rows.filter((row) => (market === 'all' || row.market === market) && (sector === null || row.sector === sector))
}

/** 업종마다 평균 등락률. 많이 오른 업종부터 */
export function sectorsOf(rows: Row[]) {
  const groups = new Map<string, Row[]>()
  for (const row of rows) groups.set(row.sector, [...(groups.get(row.sector) ?? []), row])
  return [...groups]
    .map(([name, list]) => ({
      name,
      count: list.length,
      up: list.filter((row) => row.changePct > 0).length,
      changePct: list.reduce((sum, row) => sum + row.changePct, 0) / list.length,
      valueEok: list.reduce((sum, row) => sum + row.valueEok, 0),
    }))
    .sort((a, b) => b.changePct - a.changePct)
}

export function formatEok(value: number): string {
  if (Math.abs(value) >= 1e6) return `${formatNumber(Math.round(value / 1e4))}조`
  if (Math.abs(value) >= 1e4) return `${(value / 1e4).toFixed(1)}조`
  return `${formatNumber(Math.round(value))}억`
}

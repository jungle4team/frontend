import { describe, expect, it } from 'vitest'
import { balance, todayOrders } from '../account/mock'
import { buildHistory } from './history'
import { buysOf, median, parseRecords, recordView, records, stopKept, styleOf, viewCounts } from './log'
import { parseReasons } from './reasons'

const account = balance()
const history = buildHistory({ holdings: account.holdings, orders: todayOrders(), cashKrw: account.d2EstimatedDepositKrw })
const buys = buysOf(history, parseReasons(null).list)

describe('buys', () => {
  it('lists every buy, newest first, and the same each time', () => {
    expect(buys.length).toBe(history.fills.filter((fill) => fill.side === 'buy').length)
    expect(buys[0].day).toBeGreaterThanOrEqual(buys.at(-1)!.day)
    expect(buysOf(history, parseReasons(null).list)).toEqual(buys)
  })

  it('pairs a past buy with its own sell', () => {
    const past = buys.filter((buy) => buy.sold)
    expect(past.length).toBeGreaterThan(0)
    expect(past.every((buy) => buy.held >= 0 && buy.profit !== null)).toBe(true)
  })

  it('keeps the stop rule count within the buys that reached it', () => {
    const { hit, kept } = stopKept(history.days, buys, 5)
    expect(kept).toBeLessThanOrEqual(hit)
    expect(stopKept(history.days, buys, 50).hit).toBeLessThanOrEqual(hit)
  })
})

describe('style', () => {
  it('needs at least three buys', () => {
    expect(styleOf(buys.slice(0, 2))).toBeNull()
    expect(styleOf(buys)?.total).toBe(buys.length)
    expect(median([3, 1, 2])).toBe(2)
    expect(median([])).toBeNull()
  })
})

describe('records', () => {
  it('records everything unless turned off', () => {
    expect(parseRecords(null).on).toEqual({ views: true, screens: true, surge: true, why: true })
    expect(parseRecords({ on: { views: false }, stop: 80, views: [{ symbol: '005930', time: 1 }, { symbol: 3 }] })).toEqual({
      on: { views: false, screens: true, surge: true, why: true },
      views: [{ symbol: '005930', time: 1 }],
      clearedAt: null,
      stop: 5,
    })
  })

  it('counts a stock opened again within a minute once', () => {
    recordView('005930', 1_000_000)
    recordView('005930', 1_030_000)
    recordView('000660', 1_040_000)
    recordView('005930', 1_100_000)
    expect(records().views.map((view) => view.symbol)).toEqual(['005930', '000660', '005930'])
  })

  it('adds the opened stocks to the sample counts', () => {
    const before = viewCounts([]).find((view) => view.symbol === '005930')!.count
    expect(viewCounts([{ symbol: '005930' }]).find((view) => view.symbol === '005930')!.count).toBe(before + 1)
  })
})

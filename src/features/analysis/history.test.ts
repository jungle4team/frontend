import { describe, expect, it } from 'vitest'
import { balance, todayOrders } from '../account/mock'
import { buildHistory, byStock, bySector, change, costOf, indexAt, iso, nextOpen, periodLabel, periods, stats, steps, swing } from './history'

const account = balance()
const history = buildHistory({ holdings: account.holdings, orders: todayOrders(), cashKrw: account.d2EstimatedDepositKrw })

describe('성과 기록', () => {
  it('열 때마다 같고, 오늘 체결은 계좌 주문에서 온다', () => {
    const again = buildHistory({ holdings: account.holdings, orders: todayOrders(), cashKrw: account.d2EstimatedDepositKrw })
    expect(again.fills).toEqual(history.fills)
    const today = history.fills.filter((fill) => iso(fill.day) === '2026-12-24')
    expect(today.map((fill) => fill.id).sort()).toEqual(['0000000001', '0000000002', '0000000005', '0000000006'])
    // 일부만 체결된 주문은 체결된 만큼만
    expect(today.find((fill) => fill.id === '0000000006')?.quantity).toBe(4)
  })

  it('체결이 없는 계좌는 기록이 없다', () => {
    const empty = buildHistory({ holdings: [], orders: [], cashKrw: 0 })
    expect(empty.fills).toEqual([])
    expect(periods(empty, 'week')).toEqual({ list: [], next: null })
  })

  it('수수료와 팔 때 세금을 센다', () => {
    expect(costOf('buy', 1_000_000)).toBe(150)
    expect(costOf('sell', 1_000_000)).toBe(2150)
  })

  it('쉬는 날을 건너뛴다', () => {
    expect(iso(nextOpen(Date.UTC(2026, 11, 24)))).toBe('2026-12-28')
    expect(iso(nextOpen(Date.UTC(2026, 11, 30)))).toBe('2027-01-04')
    expect(indexAt([1, 3, 5], 4)).toBe(1)
    expect(indexAt([1, 3, 5], 0)).toBe(-1)
  })

  it('끝난 기간만 리포트로 내고, 다음 것을 알려 준다', () => {
    const week = periods(history, 'week')
    expect(week.list).toHaveLength(26)
    expect(periodLabel(week.list.at(-1)!)).toBe('12월 4주차')
    expect(iso(week.list.at(-1)!.published)).toBe('2026-12-24')
    const month = periods(history, 'month')
    expect(periodLabel(month.list.at(-1)!)).toBe('2026년 11월')
    expect(periodLabel(month.next!)).toBe('2026년 12월')
    expect(iso(month.next!.published)).toBe('2027-01-04')
    expect(periods(history, 'year').list.map((item) => periodLabel(item))).toContain('2025년')
  })

  it('확정 손익은 실현손익, 배당, 이자에서 비용을 뺀 값', () => {
    const last = periods(history, 'quarter').list.at(-1)!
    const result = stats(history, last.start, last.last)
    expect(result.confirmed).toBe(result.realized + result.dividend + result.interest - result.cost)
    expect(result.count).toBeGreaterThan(0)
    // 종목별 합은 판 것의 차익에서 판 비용을 뺀 값이고, 업종별 합과 같다
    const stocks = byStock(result.fills)
    const sells = result.sells.reduce((total, fill) => total + fill.gross - fill.cost, 0)
    expect(stocks.reduce((total, item) => total + item.value, 0)).toBe(sells)
    expect(bySector(stocks).reduce((total, item) => total + item.value, 0)).toBe(sells)
    // 달마다 더한 값은 기간 전체와 같다
    expect(steps(history, last).at(-1)!.cumulativeKrw).toBe(result.confirmed)
    expect(change(history, last.start, last.last).unrealized).not.toBeNaN()
  })

  it('최근 60거래일의 출렁임', () => {
    const result = swing(history, 50_000)
    expect(result.drawdown).toBeLessThanOrEqual(0)
    expect(result.volatility).toBeGreaterThan(0)
    expect(iso(result.to)).toBe('2026-12-24')
  })
})

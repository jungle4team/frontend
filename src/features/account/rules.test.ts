import { expect, it } from 'vitest'
import { balance, todayOrders } from './testData'
import { dateTimeText, ORDER_FILTERS, quantityText, sortHoldings, timeText } from './rules'

const holdings = balance().holdings

it('고른 열의 값으로 정렬하고, 비중이 없으면 가장 작게 본다', () => {
  expect(sortHoldings(holdings, 'returnPct', true).map((h) => h.returnPct)[0]).toBe(Math.max(...holdings.map((h) => h.returnPct)))
  expect(sortHoldings(holdings, 'returnPct', false).map((h) => h.returnPct)[0]).toBe(Math.min(...holdings.map((h) => h.returnPct)))
  const withEmpty = [{ ...holdings[0], weightPct: null }, holdings[1]]
  expect(sortHoldings(withEmpty, 'weightPct', true).map((h) => h.weightPct)).toEqual([holdings[1].weightPct, null])
})

it('주문 상태를 나눠 센다', () => {
  const count = (value: string) => todayOrders().filter(ORDER_FILTERS.find((filter) => filter.value === value)!.match).length
  expect(['all', 'filled', 'open', 'rejected'].map(count)).toEqual([7, 4, 2, 1])
})

it('일부만 체결되면 몇 주가 체결됐는지 보여 준다', () => {
  const [cancelled, partial] = todayOrders()
  expect(quantityText(cancelled)).toBe('5주')
  expect(quantityText(partial)).toBe('4/10주 체결')
})

it('시각은 한국 시각으로 보여 준다', () => {
  expect(timeText('2026-12-24T09:30:05+09:00')).toBe('09:30')
  expect(timeText('2026-12-24T06:30:00Z')).toBe('15:30')
  expect(dateTimeText('2026-12-24T06:30:00Z')).toBe('12월 24일 15:30')
})

import { expect, it } from 'vitest'
import { STOCKS } from '../stock/mock'
import { balance, todayOrders } from './mock'

it('예시 잔고의 합계는 보유 종목과 맞는다', () => {
  const { holdings, holdingsValueKrw, evaluationPnlKrw, totalAssetsKrw, d2EstimatedDepositKrw } = balance()
  expect(holdingsValueKrw).toBe(holdings.reduce((sum, h) => sum + h.currentPriceKrw * h.quantity, 0))
  expect(evaluationPnlKrw).toBe(holdings.reduce((sum, h) => sum + (h.currentPriceKrw - h.averagePriceKrw) * h.quantity, 0))
  expect(totalAssetsKrw).toBe(holdingsValueKrw + d2EstimatedDepositKrw)
  expect(holdings.reduce((sum, h) => sum + h.weightPct!, 0)).toBeLessThan(100)
})

it('시세 예시에 있는 종목은 주식현황과 같은 값이다', () => {
  for (const holding of balance().holdings) {
    const stock = STOCKS.find((item) => item.symbol === holding.symbol)
    if (stock) expect([holding.name, holding.currentPriceKrw]).toEqual([stock.name, stock.price])
  }
})

it('남은 수량은 기다리는 주문에만 있다', () => {
  expect(todayOrders().map((o) => o.remainingQuantity)).toEqual([0, 6, 0, 0, 5, 0, 0])
})

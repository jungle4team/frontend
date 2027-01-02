import { describe, expect, it } from 'vitest'
import { addPlans, parsePlans, plans, removePlan } from './plans'

describe('order plans', () => {
  it('keeps only whole, positive, well-formed plans', () => {
    const good = { id: 'a', symbol: '005930', side: 'BUY', quantity: 2, price: 70000 }
    expect(parsePlans(null)).toEqual([])
    expect(parsePlans([good, { ...good, id: 'b', quantity: 0 }, { ...good, id: 'c', side: 'HOLD' }, { ...good, id: 'd', price: 1.5 }, 'x'])).toEqual([good])
  })

  it('turns added shares into buys and removed shares into sells', () => {
    const made = addPlans([
      { symbol: '005930', delta: 3, price: 70000 },
      { symbol: '000660', delta: -1, price: 200000 },
      { symbol: '035420', delta: 0, price: 180000 },
    ])
    expect(made).toBe(2)
    expect(plans().map(({ symbol, side, quantity }) => ({ symbol, side, quantity }))).toEqual([
      { symbol: '005930', side: 'BUY', quantity: 3 },
      { symbol: '000660', side: 'SELL', quantity: 1 },
    ])
  })

  it('removes one plan', () => {
    removePlan(plans()[0].id)
    expect(plans().map((plan) => plan.symbol)).toEqual(['000660'])
  })
})

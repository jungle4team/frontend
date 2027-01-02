import { describe, expect, it } from 'vitest'
import { rememberStockView, setOrderFill, stockView } from './stockView'

describe('주문 초안 담기', () => {
  it('두 종목 보기를 풀어 주문 칸이 보이게 한다', () => {
    rememberStockView({ pair: { symbol: '000660', venue: 'KRX' } })
    setOrderFill(undefined)
    expect(stockView().pair).toBeDefined()
    setOrderFill({ symbol: '005930', side: 'SELL', quantity: 3 })
    expect(stockView().pair).toBeUndefined()
  })
})

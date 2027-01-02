import { describe, expect, it } from 'vitest'
import { orderFill, rememberStockView, setOrderFill, stockView } from './stockView'

describe('주문 초안 담기', () => {
  it('두 종목 보기를 풀어 주문 칸이 보이게 한다', () => {
    rememberStockView({ pair: { symbol: '000660', venue: 'KRX' } })
    setOrderFill(undefined)
    expect(stockView().pair).toBeDefined()
    setOrderFill({ symbol: '005930', side: 'SELL', quantity: 3 })
    expect(stockView().pair).toBeUndefined()
  })

  it('담을 때 보던 거래소를 함께 적어, 거래소를 바꾸면 버릴 수 있게 한다', () => {
    rememberStockView({ venue: 'NXT' })
    setOrderFill({ symbol: '005930', side: 'BUY', quantity: 1 })
    expect(orderFill()?.venue).toBe('NXT')
    rememberStockView({ venue: 'KRX' })
    expect(orderFill()).toBeUndefined()
    setOrderFill(undefined)
  })
})

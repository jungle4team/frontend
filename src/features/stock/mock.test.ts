import { expect, it } from 'vitest'
import { tickSize } from '../../shared/format'
import { dailyBars, orderBook, STOCKS } from './mock'

const onTick = (price: number) => price % tickSize(price) === 0

it('봉은 날짜순이고 고가와 저가가 시가와 종가를 감싸며 마지막 종가가 지금 값이다', () => {
  for (const stock of STOCKS) {
    const bars = dailyBars(stock.symbol)
    expect(bars).toHaveLength(250)
    expect(bars.at(-1)!.close).toBe(stock.price)
    bars.forEach((bar, i) => {
      expect(bar.low).toBeLessThanOrEqual(Math.min(bar.open, bar.close))
      expect(bar.high).toBeGreaterThanOrEqual(Math.max(bar.open, bar.close))
      expect([bar.open, bar.high, bar.low, bar.close].every(onTick)).toBe(true)
      if (i > 0) expect(bar.time).toBeGreaterThan(bars[i - 1].time)
    })
  }
})

it('호가는 양쪽 10단계이고 가장 좋은 값부터 호가 단위로 벌어진다', () => {
  for (const stock of STOCKS) {
    const { asks, bids, totalAskQuantity } = orderBook(stock.symbol)
    expect(asks).toHaveLength(10)
    expect(bids).toHaveLength(10)
    expect(bids[0].price).toBe(stock.price)
    expect([...asks, ...bids].every((level) => onTick(level.price))).toBe(true)
    for (let i = 1; i < 10; i++) {
      expect(asks[i].price).toBeGreaterThan(asks[i - 1].price)
      expect(bids[i].price).toBeLessThan(bids[i - 1].price)
    }
    expect(totalAskQuantity).toBe(asks.reduce((sum, level) => sum + level.quantity, 0))
  }
})

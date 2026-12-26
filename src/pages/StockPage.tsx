import { useMemo, useState } from 'react'
import { CandleChart } from '../features/chart/CandleChart'
import { aggregate } from '../features/chart/frames'
import { OrderPanel } from '../features/order/OrderPanel'
import { dailyBars, orderBook, STOCKS } from '../features/stock/mock'
import { OrderBookTable } from '../features/stock/OrderBookTable'
import { StockHeader } from '../features/stock/StockHeader'
import type { StockPrice } from '../features/stock/types'
import { Watchlist } from '../features/stock/Watchlist'
import { Segmented } from '../shared/ui/Segmented'
import { useIsDark } from '../shared/ui/theme'
import './StockPage.css'

const FRAMES = [
  { value: 'day', label: '일' },
  { value: 'week', label: '주' },
  { value: 'month', label: '월' },
] as const

type View = { symbol: string; frame: (typeof FRAMES)[number]['value'] }

// 설정이나 다른 탭에 갔다 와도 보던 종목과 봉 주기가 남는다
let remembered: View = { symbol: STOCKS[0].symbol, frame: 'day' }

export function StockPage() {
  const [view, setView] = useState(remembered)
  const change = (next: Partial<View>) => {
    remembered = { ...view, ...next }
    setView(remembered)
  }
  const dark = useIsDark()

  const items = useMemo<StockPrice[]>(
    () => STOCKS.map((stock) => ({ ...stock, prevClose: dailyBars(stock.symbol).at(-2)!.close })),
    [],
  )
  const daily = useMemo(() => dailyBars(view.symbol), [view.symbol])
  const bars = useMemo(() => aggregate(daily, view.frame), [daily, view.frame])
  const book = useMemo(() => orderBook(view.symbol), [view.symbol])

  const stock = items.find((item) => item.symbol === view.symbol)!
  const frameLabel = FRAMES.find((frame) => frame.value === view.frame)!.label

  return (
    <div className="stock-page">
      <div className="stock-side">
        <Watchlist items={items} selected={view.symbol} onSelect={(symbol) => change({ symbol })} />
        <OrderBookTable book={book} price={stock.price} prevClose={stock.prevClose} />
      </div>
      <section className="stock-main" aria-label={`${stock.name} 차트`}>
        <div className="stock-bar">
          <StockHeader {...stock} />
          <Segmented label="봉 주기" options={FRAMES} value={view.frame} onChange={(frame) => change({ frame })} />
        </div>
        <CandleChart label={`${stock.name} ${frameLabel}봉 차트`} bars={bars} frame={view.frame} dark={dark} />
      </section>
      <div className="stock-order">
        <OrderPanel
          key={stock.symbol}
          symbol={stock.symbol}
          name={stock.name}
          price={stock.price}
          bestAsk={book.asks[0].price}
          bestBid={book.bids[0].price}
        />
      </div>
    </div>
  )
}

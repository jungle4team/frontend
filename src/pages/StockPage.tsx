import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { recordView } from '../features/analysis/log'
import { CandleChart } from '../features/chart/CandleChart'
import { DrawingMenu } from '../features/chart/DrawingMenu'
import { aggregate } from '../features/chart/frames'
import { IndicatorMenu } from '../features/chart/IndicatorMenu'
import { loadSettings, saveSettings, subscribeSettings, tooFew } from '../features/chart/settings'
import { useDrawing } from '../features/chart/useDrawing'
import { OrderPanel } from '../features/order/OrderPanel'
import { dailyBars, orderBook, quote } from '../features/stock/mock'
import { OrderBookTable } from '../features/stock/OrderBookTable'
import { StockHeader } from '../features/stock/StockHeader'
import { recentList, remembered, useList, watchList } from '../features/stock/watch'
import { Watchlist } from '../features/stock/Watchlist'
import { Segmented } from '../shared/ui/Segmented'
import { useIsDark } from '../shared/ui/theme'
import './StockPage.css'
import { orderFill, rememberStockView, setOrderFill, stockView, subscribeOrderFill, subscribeStockView, type StockView } from './stockView'

const FRAMES = [
  { value: 'day', label: '일' },
  { value: 'week', label: '주' },
  { value: 'month', label: '월' },
] as const

export function StockPage() {
  // 대화창에서 바꿔도 따라 그리도록 구독한다
  const view = useSyncExternalStore(subscribeStockView, stockView)
  // 담아 온 값은 그 종목의 주문 칸에만 채운다. 누르든 대화창에서든 다른 종목으로 바뀌면 버린다.
  // 창을 연 채로 대화창이 채우면 새로 받아 주문 칸을 다시 만든다
  const pending = useSyncExternalStore(subscribeOrderFill, orderFill)
  const [fill, setFill] = useState(pending)
  if (pending && pending.id !== fill?.id) setFill(pending)
  else if (fill && fill.symbol !== view.symbol) setFill(undefined)
  useEffect(() => {
    if (pending) setOrderFill(undefined)
  }, [pending])
  const change = (next: Partial<StockView>) => rememberStockView(next)
  const chart = useSyncExternalStore(subscribeSettings, loadSettings)
  const dark = useIsDark()
  const drawing = useDrawing(view.symbol)

  const watched = useList(watchList)
  const items = useMemo(() => watched.map(quote), [watched])
  useEffect(() => recentList.set(remembered(recentList.get(), view.symbol)), [view.symbol])
  // 내 계좌의 행동 로그가 쓰는 조회 기록
  useEffect(() => recordView(view.symbol), [view.symbol])
  const daily = useMemo(() => dailyBars(view.symbol), [view.symbol])
  const bars = useMemo(() => aggregate(daily, view.frame), [daily, view.frame])
  const book = useMemo(() => orderBook(view.symbol), [view.symbol])

  const stock = useMemo(() => quote(view.symbol), [view.symbol])
  const frameLabel = FRAMES.find((frame) => frame.value === view.frame)!.label
  const missing = tooFew(bars.length, chart)

  return (
    <div className="stock-page">
      <div className="stock-side">
        <Watchlist items={items} selected={view.symbol} onSelect={(symbol) => change({ symbol })} />
        <OrderBookTable book={book} price={stock.price} prevClose={stock.prevClose} />
      </div>
      <section className="stock-main" aria-label={`${stock.name} 차트`}>
        <div className="stock-bar">
          <StockHeader {...stock} />
          <div className="stock-tools">
            <Segmented label="봉 주기" options={FRAMES} value={view.frame} onChange={(frame) => change({ frame })} />
            <IndicatorMenu settings={chart} onChange={saveSettings} />
            <DrawingMenu drawing={drawing} />
          </div>
          {missing.length > 0 && (
            <p className="stock-note sub" role="status">
              봉이 {bars.length}개라 아직 못 그려요: {missing.join(', ')}
            </p>
          )}
        </div>
        <CandleChart
          label={`${stock.name} ${frameLabel}봉 차트`}
          bars={bars}
          frame={view.frame}
          indicators={chart.on}
          extras={chart.extras}
          mas={chart.mas}
          dark={dark}
          drawing={drawing}
        />
      </section>
      <div className="stock-order">
        <OrderPanel
          key={`${stock.symbol}:${fill?.id ?? 0}`}
          symbol={stock.symbol}
          name={stock.name}
          price={stock.price}
          bestAsk={book.asks[0].price}
          bestBid={book.bids[0].price}
          initial={fill?.symbol === stock.symbol ? fill : undefined}
        />
      </div>
    </div>
  )
}

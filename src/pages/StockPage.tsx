import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { recordView } from '../features/analysis/log'
import { CandleChart } from '../features/chart/CandleChart'
import { DrawingMenu } from '../features/chart/DrawingMenu'
import { aggregate, isIntraday } from '../features/chart/frames'
import { IndicatorMenu } from '../features/chart/IndicatorMenu'
import { loadSettings, saveSettings, subscribeSettings, tooFew } from '../features/chart/settings'
import { useDrawing } from '../features/chart/useDrawing'
import { FeedStatus } from '../features/market/FeedStatus'
import { LiveChart } from '../features/market/LiveChart'
import { LivePane } from '../features/market/LivePane'
import { LiveQuote } from '../features/market/LiveQuote'
import { referencePrice, visibleBook } from '../features/market/state'
import { useMarket, type Market } from '../features/market/useMarket'
import { MINUTE_FRAMES, minuteBars, prevCloseOf, VENUES, type MinuteFrame } from '../features/market/view'
import { OrderPanel } from '../features/order/OrderPanel'
import { dailyBars, orderBook, quote } from '../features/stock/mock'
import { OrderBookTable } from '../features/stock/OrderBookTable'
import { StockHeader } from '../features/stock/StockHeader'
import { recentList, remembered, useList, watchList } from '../features/stock/watch'
import { Watchlist } from '../features/stock/Watchlist'
import { Segmented } from '../shared/ui/Segmented'
import { useIsDark } from '../shared/ui/theme'
import './StockPage.css'
import { orderFill, rememberStockView, setOrderFill, showFrame, stockView, subscribeOrderFill, subscribeStockView, type StockView } from './stockView'

const FRAMES = [
  { value: 'day', label: '일' },
  { value: 'week', label: '주' },
  { value: 'month', label: '월' },
] as const
// 분·시간봉은 시세 서버에 붙었을 때만 있다. 자주 보는 것만 늘어놓고 나머지는 고르는 칸에 둔다
const LIVE_FRAMES = [{ value: '1m', label: '1분' }, { value: '5m', label: '5분' }, ...FRAMES] as const
const MORE_FRAMES = MINUTE_FRAMES.filter((item) => !LIVE_FRAMES.some((quick) => quick.value === item.value))

export function StockPage() {
  // 대화창에서 바꿔도 따라 그리도록 구독한다
  const view = useSyncExternalStore(subscribeStockView, stockView)
  const market = useMarket(view.symbol, view.venue)
  const { state, live } = market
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

  const stock = useMemo(() => quote(view.symbol), [view.symbol])
  const { tick } = state
  const prevClose = prevCloseOf(tick)
  const watched = useList(watchList)
  // 실시간일 때 고른 종목은 목록에도 같은 값을 적는다
  const items = watched.map((symbol) => {
    const item = quote(symbol)
    return live && tick && symbol === view.symbol ? { ...item, price: tick.price, prevClose: prevClose ?? item.prevClose } : item
  })
  useEffect(() => recentList.set(remembered(recentList.get(), view.symbol)), [view.symbol])
  // 내 계좌의 행동 로그가 쓰는 조회 기록
  useEffect(() => recordView(view.symbol), [view.symbol])
  const frame = live ? (view.frame ?? '1m') : view.frame && !isIntraday(view.frame) ? view.frame : 'day'
  const minute = isIntraday(frame)
  useEffect(() => {
    showFrame(frame)
    return () => showFrame(undefined)
  }, [frame])
  const daily = useMemo(() => dailyBars(view.symbol), [view.symbol])
  const bars = useMemo(() => (minute ? [] : aggregate(daily, frame)), [daily, frame, minute])
  const sampleBook = useMemo(() => orderBook(view.symbol), [view.symbol])

  const frameLabel = [...MINUTE_FRAMES, ...FRAMES].find((item) => item.value === frame)!.label
  const count = minute ? minuteBars(state.tradingDay, state.candles, frame as MinuteFrame, view.venue).length : bars.length
  const more = MORE_FRAMES.some((item) => item.value === frame)
  const missing = count ? tooFew(count, chart) : []
  const chartProps = { indicators: chart.on, extras: chart.extras, mas: chart.mas, dark }

  // 시세 서버에 붙었으면 호가와 참고가는 서버 값만 쓴다
  const liveBook = visibleBook(state)
  const reference = live ? referencePrice(state) : stock.price
  const bestAsk = live ? liveBook?.asks[0].price || null : sampleBook.asks[0].price
  const bestBid = live ? liveBook?.bids[0].price || null : sampleBook.bids[0].price

  if (live && view.pair) {
    return <Pair market={market} frame={minute ? (frame as MinuteFrame) : '1m'} pair={view.pair} chart={chartProps} />
  }

  return (
    <div className="stock-page">
      <div className="stock-side">
        <Watchlist items={items} selected={view.symbol} onSelect={(symbol) => change({ symbol })} note={!live ? undefined : tick ? '다른 종목은 예시' : '예시'} />
        {live ? (
          <OrderBookTable book={liveBook} price={tick?.price ?? null} prevClose={prevClose} ratio={liveBook?.quantityRatio ?? null} empty={state.unavailable ? '받을 수 없어요' : undefined} />
        ) : (
          <OrderBookTable book={sampleBook} price={stock.price} prevClose={stock.prevClose} />
        )}
      </div>
      <section className="stock-main" aria-label={`${stock.name} 차트`}>
        <div className="stock-bar">
          {live ? <LiveQuote state={state} name={stock.name} /> : <StockHeader {...stock} />}
          <div className="stock-tools">
            {live && <Segmented label="시장" options={VENUES} value={view.venue} onChange={(venue) => change({ venue })} />}
            {live ? (
              <>
                <Segmented label="봉 주기" options={LIVE_FRAMES} value={frame as (typeof LIVE_FRAMES)[number]['value']} onChange={(next) => change({ frame: next })} />
                <select className="frame-more" aria-label="다른 분봉" data-on={more || undefined} value={more ? frame : ''} onChange={(event) => change({ frame: event.target.value as MinuteFrame })}>
                  <option value="" disabled hidden>
                    다른 분봉
                  </option>
                  {MORE_FRAMES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <Segmented label="봉 주기" options={FRAMES} value={frame as 'day' | 'week' | 'month'} onChange={(next) => change({ frame: next })} />
            )}
            <IndicatorMenu settings={chart} onChange={saveSettings} />
            <DrawingMenu drawing={drawing} />
            {live && (
              <button type="button" className="pair-button" onClick={() => change({ pair: { symbol: view.symbol === '000660' ? '005930' : '000660', venue: 'KRX', frame: minute ? (frame as MinuteFrame) : '1m' } })}>
                두 종목
              </button>
            )}
          </div>
          <div className="stock-note">
            <FeedStatus market={market} />
          </div>
          {live && !minute && <p className="stock-note sub">일·주·월봉은 예시 값이에요.</p>}
          {missing.length > 0 && (
            <p className="stock-note sub" role="status">
              봉이 {count}개라 아직 못 그려요: {missing.join(', ')}
            </p>
          )}
        </div>
        {minute ? (
          <LiveChart {...chartProps} state={state} frame={frame as MinuteFrame} onOlder={market.loadOlder} label={`${stock.name} ${frameLabel}봉 차트`} drawing={drawing} />
        ) : (
          <CandleChart {...chartProps} label={`${stock.name} ${frameLabel}봉 차트`} bars={bars} frame={frame} drawing={drawing} />
        )}
      </section>
      <div className="stock-order">
        <OrderPanel
          // 다시 채우면 새로 만든다. 예시에서 실시간으로 바뀔 때도 새로 만들어, 예시 값이 주문 칸에 남지 않게 한다
          key={`${stock.symbol}:${live ? 'live' : 'sample'}:${fill?.id ?? 0}`}
          symbol={stock.symbol}
          name={stock.name}
          price={reference}
          bestAsk={bestAsk}
          bestBid={bestBid}
          stale={live && reference === null}
          initial={fill?.symbol === stock.symbol ? fill : undefined}
        />
      </div>
    </div>
  )
}

/** 두 종목을 나란히. 어느 종목의 주문인지 헷갈리지 않게 주문 칸은 두지 않는다 */
function Pair({ market, frame, pair, chart }: { market: Market; frame: MinuteFrame; pair: NonNullable<StockView['pair']>; chart: Parameters<typeof LivePane>[0]['chart'] }) {
  const other = useMarket(pair.symbol, pair.venue)
  return (
    <div className="stock-pair">
      <LivePane market={market} chart={chart} frame={frame} onFrame={(next) => rememberStockView({ frame: next })} onSymbol={(symbol) => rememberStockView({ symbol })} onVenue={(venue) => rememberStockView({ venue })} />
      <LivePane market={other} chart={chart} frame={pair.frame ?? '1m'} onFrame={(next) => rememberStockView({ pair: { ...pair, frame: next } })} onSymbol={(symbol) => rememberStockView({ pair: { ...pair, symbol } })} onVenue={(venue) => rememberStockView({ pair: { ...pair, venue } })}>
        <button type="button" className="pair-button" onClick={() => rememberStockView({ pair: undefined })}>
          하나로 보기
        </button>
      </LivePane>
    </div>
  )
}

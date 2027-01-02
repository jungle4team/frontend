import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { recordView } from '../features/analysis/log'
import { useSession } from '../features/auth/session'
import { CandleChart } from '../features/chart/CandleChart'
import { DrawingMenu } from '../features/chart/DrawingMenu'
import { aggregate, isIntraday } from '../features/chart/frames'
import { IndicatorMenu } from '../features/chart/IndicatorMenu'
import { loadSettings, saveSettings, subscribeSettings, tooFew } from '../features/chart/settings'
import type { Bar } from '../features/chart/types'
import { useDrawing } from '../features/chart/useDrawing'
import { FeedStatus } from '../features/market/FeedStatus'
import { LiveChart } from '../features/market/LiveChart'
import { LivePane } from '../features/market/LivePane'
import { LiveQuote } from '../features/market/LiveQuote'
import { orderBlock, orderNote, referencePrice, visibleBook } from '../features/market/state'
import { useMarket, type Market } from '../features/market/useMarket'
import { MINUTE_FRAMES, minuteBars, prevCloseOf, VENUES, type MinuteFrame } from '../features/market/view'
import { OrderPanel } from '../features/order/OrderPanel'
import { orderTarget } from '../features/order/target'
import { dailyBars, orderBook, quote } from '../features/stock/mock'
import { useHistory } from '../features/stock/history'
import { HistoryEmpty } from '../features/stock/HistoryEmpty'
import { useQuotes } from '../features/stock/quotes'
import { OrderBookTable } from '../features/stock/OrderBookTable'
import { StockHeader } from '../features/stock/StockHeader'
import { recentList, remembered, useList, watchList } from '../features/stock/watch'
import { Watchlist } from '../features/stock/Watchlist'
import { Segmented } from '../shared/ui/Segmented'
import { useIsDark } from '../shared/ui/theme'
import './StockPage.css'
import { orderFill, pairDisplay, rememberStockView, setOrderFill, showFrame, stockView, subscribeOrderFill, subscribeStockView, type StockView } from './stockView'

const FRAMES = [
  { value: 'day', label: '일' },
  { value: 'week', label: '주' },
  { value: 'month', label: '월' },
] as const
// 분·시간봉은 시세 서버에 붙었을 때만 있다. 자주 보는 것만 늘어놓고 나머지는 고르는 칸에 둔다
const LIVE_FRAMES = [{ value: '1m', label: '1분' }, { value: '5m', label: '5분' }, ...FRAMES] as const
const MORE_FRAMES = MINUTE_FRAMES.filter((item) => !LIVE_FRAMES.some((quick) => quick.value === item.value))

const NO_BARS: Bar[] = []

export function StockPage() {
  // 대화창에서 바꿔도 따라 그리도록 구독한다
  const view = useSyncExternalStore(subscribeStockView, stockView)
  const market = useMarket(view.symbol, view.venue)
  const { state, live } = market
  // 담아 온 초안은 처음 연 종목에만 채운다. 누르든 대화창에서든 다른 종목으로 바뀌면 버린다
  const [fill, setFill] = useState(orderFill)
  // 창이 열린 채 새로 담으면 주문 칸을 새로 만든다
  const [round, setRound] = useState(0)
  useEffect(() => {
    setOrderFill(undefined)
    return subscribeOrderFill(() => {
      const next = orderFill()
      if (!next) return
      setFill(next)
      setRound((n) => n + 1)
      setOrderFill(undefined)
    })
  }, [])
  if (fill && (fill.symbol !== view.symbol || fill.venue !== view.venue)) setFill(undefined)
  // 시세를 다시 받기 시작하면 주문 상태도 다시 묻는다. 개인 체결통보는 시세 연결과 함께 붙는다
  useEffect(() => {
    if (state.subscribed) void orderTarget()
  }, [state.subscribed])
  const change = (next: Partial<StockView>) => rememberStockView(next)
  const chart = useSyncExternalStore(subscribeSettings, loadSettings)
  const dark = useIsDark()
  const drawing = useDrawing(view.symbol)

  const stock = useMemo(() => quote(view.symbol), [view.symbol])
  const { tick } = state
  const prevClose = prevCloseOf(tick)
  const watched = useList(watchList)
  // 실시간 시세가 붙었을 때만 서버 값을 쓴다. 일·주·월봉과 같은 조건이다
  const session = useSession()
  const userId = live && session.status === 'member' ? session.me.userId : undefined
  // 고른 종목은 관심 목록에 없어도 받는다. 이름 옆의 표시에 쓴다
  const quotes = useQuotes(userId, [view.symbol, ...watched.filter((symbol) => symbol !== view.symbol)], view.venue)
  const flags = quotes.kind === 'live' ? quotes.bySymbol[view.symbol]?.flags : undefined
  // 실시간일 때 고른 종목은 목록에도 같은 값을 적는다
  const items = watched.map((symbol) => {
    const sample = quote(symbol)
    const got = quotes.kind === 'live' ? quotes.bySymbol[symbol] : undefined
    const item = quotes.kind === 'sample' ? sample : { ...sample, ...got, unknown: !got }
    return live && tick && symbol === view.symbol ? { ...item, unknown: false, price: tick.price, prevClose: prevClose ?? item.prevClose } : item
  })
  useEffect(() => recentList.set(remembered(recentList.get(), view.symbol)), [view.symbol])
  // 내 계좌의 행동 로그가 쓰는 조회 기록
  useEffect(() => recordView(view.symbol), [view.symbol])
  const frame = live ? (view.frame ?? '1m') : view.frame && !isIntraday(view.frame) ? view.frame : 'day'
  const minute = isIntraday(frame)
  const display = pairDisplay(view, live)
  const visibleFrame = display?.frame ?? frame
  const isPair = Boolean(display)
  useEffect(() => {
    showFrame(visibleFrame, isPair)
    return () => showFrame(undefined)
  }, [visibleFrame, isPair])
  // 실시간 시세가 붙었을 때만 실제 일·주·월봉을 부른다. 예시 화면에는 예시 봉을 둔다
  const { history, retry } = useHistory(userId, view.symbol, view.venue, minute ? null : (frame as 'day' | 'week' | 'month'))
  const sampleBars = useMemo(() => (minute ? [] : aggregate(dailyBars(view.symbol), frame)), [view.symbol, frame, minute])
  const bars = history.kind === 'sample' ? sampleBars : history.kind === 'real' ? history.bars : NO_BARS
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

  if (display) {
    return <Pair market={market} frame={display.frame} pair={display.pair} chart={chartProps} />
  }

  return (
    <div className="stock-page">
      <div className="stock-side">
        <Watchlist items={items} selected={view.symbol} onSelect={(symbol) => change({ symbol })} note={!live || quotes.kind === 'live' ? undefined : tick ? '다른 종목은 예시' : '예시'} />
        {live ? (
          <OrderBookTable book={liveBook} price={tick?.price ?? null} prevClose={prevClose} ratio={liveBook?.quantityRatio ?? null} empty={state.unavailable ? '받을 수 없어요' : undefined} />
        ) : (
          <OrderBookTable book={sampleBook} price={stock.price} prevClose={stock.prevClose} />
        )}
      </div>
      <section className="stock-main" aria-label={`${stock.name} 차트`}>
        <div className="stock-bar">
          {live ? <LiveQuote state={state} name={stock.name} flags={flags} /> : <StockHeader {...stock} />}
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
          {live && !minute && history.kind === 'sample' && <p className="stock-note sub">일·주·월봉은 예시 값이에요.</p>}
          {missing.length > 0 && (
            <p className="stock-note sub" role="status">
              봉이 {count}개라 아직 못 그려요: {missing.join(', ')}
            </p>
          )}
        </div>
        {minute ? (
          <LiveChart {...chartProps} state={state} frame={frame as MinuteFrame} onOlder={market.loadOlder} label={`${stock.name} ${frameLabel}봉 차트`} drawing={drawing} />
        ) : bars.length > 0 ? (
          <CandleChart {...chartProps} label={`${stock.name} ${frameLabel}봉 차트`} bars={bars} frame={frame} drawing={drawing} />
        ) : (
          <HistoryEmpty history={history} label={frameLabel} onRetry={retry} />
        )}
      </section>
      <div className="stock-order">
        <OrderPanel
          // 시세가 붙어도 새로 만들지 않아 직접 넣은 가격이 남는다. 예시 값은 sample일 때 주문 칸에 들어가지 않는다.
          // 종목이나 거래소를 바꾸면 새로 만들어 앞의 지정가와 수량을 비운다
          key={`${stock.symbol}:${view.venue}:${round}`}
          symbol={stock.symbol}
          name={stock.name}
          price={reference}
          bestAsk={bestAsk}
          bestBid={bestBid}
          stale={live && reference === null}
          sample={!live}
          venue={view.venue}
          quoteBlock={orderBlock(state)}
          quoteNote={orderNote(state)}
          initial={fill?.symbol === stock.symbol ? fill : undefined}
        />
      </div>
    </div>
  )
}

/** 두 종목을 나란히. 어느 종목의 주문인지 헷갈리지 않게 주문 칸은 두지 않는다 */
function Pair({ market, frame, pair, chart }: { market: Market; frame: MinuteFrame; pair: NonNullable<StockView['pair']> & { frame: MinuteFrame }; chart: Parameters<typeof LivePane>[0]['chart'] }) {
  const other = useMarket(pair.symbol, pair.venue)
  return (
    <div className="stock-pair">
      <LivePane market={market} chart={chart} frame={frame} onFrame={(next) => rememberStockView({ frame: next })} onSymbol={(symbol) => rememberStockView({ symbol })} onVenue={(venue) => rememberStockView({ venue })} />
      <LivePane market={other} chart={chart} frame={pair.frame} onFrame={(next) => rememberStockView({ pair: { ...pair, frame: next } })} onSymbol={(symbol) => rememberStockView({ pair: { ...pair, symbol } })} onVenue={(venue) => rememberStockView({ pair: { ...pair, venue } })}>
        <button type="button" className="pair-button" onClick={() => rememberStockView({ pair: undefined })}>
          하나로 보기
        </button>
      </LivePane>
    </div>
  )
}

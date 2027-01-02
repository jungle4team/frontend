import { useEffect, useState, useSyncExternalStore } from 'react'
import { useSession } from '../features/auth/session'
import { activity } from '../features/activity/collector'
import { CandleChart } from '../features/chart/CandleChart'
import { DrawingMenu } from '../features/chart/DrawingMenu'
import { isIntraday } from '../features/chart/frames'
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
import { useStockNames } from '../features/stock/catalog'
import { useHistory } from '../features/stock/history'
import { HistoryEmpty } from '../features/stock/HistoryEmpty'
import { useQuotes } from '../features/stock/quotes'
import { OrderBookTable } from '../features/stock/OrderBookTable'
import { rememberRecent, useWatched } from '../features/stock/watch'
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
  if (fill && fill.symbol !== view.symbol) setFill(undefined)
  // 시세를 다시 받기 시작하면 주문 상태도 다시 묻는다. 개인 체결통보는 시세 연결과 함께 붙는다
  useEffect(() => {
    if (state.subscribed) void orderTarget()
  }, [state.subscribed])
  const change = (next: Partial<StockView>) => {
    rememberStockView(next)
    if (live && next.symbol) activity.view({ type: 'stock_view', symbol: next.symbol })
  }
  const chart = useSyncExternalStore(subscribeSettings, loadSettings)
  const dark = useIsDark()
  const drawing = useDrawing(view.symbol)

  const { tick } = state
  const prevClose = prevCloseOf(tick)
  const watch = useWatched()
  const watched = watch.symbols
  const nameOf = useStockNames()
  const name = nameOf(view.symbol)
  // 실시간 연결이 없어도 로그인했으면 현재가와 일·주·월봉은 조회할 수 있다
  const session = useSession()
  const userId = session.status === 'member' ? session.me.userId : undefined
  // 고른 종목은 관심 목록에 없어도 받는다. 이름 옆의 표시와, 체결이 아직 없을 때의 현재가에 쓴다
  const quotes = useQuotes(userId, [view.symbol, ...watched.filter((symbol) => symbol !== view.symbol)], view.venue)
  const quote = quotes.bySymbol[view.symbol]
  // 고른 종목은 목록에도 실시간 값을 적는다
  const items = watched.map((symbol) => {
    const got = quotes.bySymbol[symbol]
    const now = tick && symbol === view.symbol ? { price: tick.price, prevClose: prevClose ?? got?.prevClose ?? tick.price } : got
    return { symbol, name: nameOf(symbol), quote: now }
  })
  useEffect(() => rememberRecent(view.symbol), [view.symbol])
  const frame = live ? (view.frame ?? '1m') : view.frame && !isIntraday(view.frame) ? view.frame : 'day'
  const minute = isIntraday(frame)
  const display = pairDisplay(view, live)
  const visibleFrame = display?.frame ?? frame
  const isPair = Boolean(display)
  useEffect(() => {
    showFrame(visibleFrame, isPair)
    return () => showFrame(undefined)
  }, [visibleFrame, isPair])
  const { history, retry } = useHistory(userId, view.symbol, view.venue, minute ? null : (frame as 'day' | 'week' | 'month'))
  const bars = history.kind === 'real' ? history.bars : NO_BARS

  const frameLabel = [...MINUTE_FRAMES, ...FRAMES].find((item) => item.value === frame)!.label
  const count = minute ? minuteBars(state.tradingDay, state.candles, frame as MinuteFrame, view.venue).length : bars.length
  const more = MORE_FRAMES.some((item) => item.value === frame)
  const missing = count ? tooFew(count, chart) : []
  const chartProps = { indicators: chart.on, extras: chart.extras, mas: chart.mas, dark }

  const reference = referencePrice(state)
  const book = visibleBook(state)
  const bestAsk = book?.asks[0]?.price || null
  const bestBid = book?.bids[0]?.price || null

  if (display) {
    return <Pair market={market} frame={display.frame} pair={display.pair} chart={chartProps} />
  }

  return (
    <div className="stock-page" data-example={live ? undefined : true}>
      <div className="stock-side">
        <Watchlist items={items} selected={view.symbol} onSelect={(symbol) => change({ symbol })} empty={watch.state === 'failed' ? '관심 종목을 불러오지 못했어요.' : '관심 종목이 없어요.'} />
        <OrderBookTable book={book} price={tick?.price ?? null} prevClose={prevClose} ratio={book?.quantityRatio ?? null} empty={!live ? '시세에 연결되면 보여요' : state.unavailable ? '받을 수 없어요' : undefined} />
      </div>
      <section className="stock-main" data-block="chart" aria-label={`${name} 차트`}>
        <div className="stock-bar">
          <LiveQuote state={state} name={name} quote={quote} />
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
          {missing.length > 0 && (
            <p className="stock-note sub" role="status">
              봉이 {count}개라 아직 못 그려요: {missing.join(', ')}
            </p>
          )}
        </div>
        {minute ? (
          <LiveChart {...chartProps} state={state} frame={frame as MinuteFrame} onOlder={market.loadOlder} label={`${name} ${frameLabel}봉 차트`} drawing={drawing} />
        ) : bars.length > 0 ? (
          <CandleChart {...chartProps} label={`${name} ${frameLabel}봉 차트`} bars={bars} frame={frame} drawing={drawing} />
        ) : (
          <HistoryEmpty history={history} label={frameLabel} onRetry={retry} />
        )}
      </section>
      <div className="stock-order" data-example>
        <OrderPanel
          // 시세가 붙어도 새로 만들지 않아 직접 넣은 가격이 남는다. 시세에 닿기 전에는 값을 채우지 않는다.
          // 종목이나 거래소를 바꾸면 새로 만들어 앞의 지정가와 수량을 비운다
          key={`${view.symbol}:${view.venue}:${round}`}
          symbol={view.symbol}
          name={name}
          price={reference}
          bestAsk={bestAsk}
          bestBid={bestBid}
          stale={live && reference === null}
          offline={!live}
          venue={view.venue}
          quoteBlock={orderBlock(state)}
          quoteNote={orderNote(state)}
          initial={fill?.symbol === view.symbol ? fill : undefined}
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

// 내 탭의 블록. 다른 화면에서 쓰는 칸을 그대로 가져다 놓는다
import { useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { goPage } from '../../pages/routes'
import { canShowStock, stockView, subscribeStockView } from '../../pages/stockView'
import { changeClass, formatNumber, formatRate } from '../../shared/format'
import { Segmented } from '../../shared/ui/Segmented'
import { useIsDark } from '../../shared/ui/theme'
import '../account/account.css'
import { AccountSummary } from '../account/AccountSummary'
import { HoldingsTable } from '../account/HoldingsTable'
import { holdingsOf, reloadAccount, type AccountData } from '../account/live'
import { balance, todayOrders } from '../account/mock'
import { TodayOrders } from '../account/TodayOrders'
import { useSession } from '../auth/session'
import { EventList } from '../briefing/EventList'
import { IssueCards } from '../briefing/Issues'
import { EVENTS, FLOWS, INDEXES, LAST_DAY, NEWS, SECTOR_NOTE } from '../briefing/mock'
import { NewsFeed } from '../briefing/NewsFeed'
import { ClosingSummary, IndexGrid, InvestorFlows } from '../briefing/Signal'
import { lookup, rateOf, SECTORS, useIssues } from '../briefing/stocks'
import { CandleChart } from '../chart/CandleChart'
import { DrawingMenu } from '../chart/DrawingMenu'
import { aggregate, isIntraday, type Frame } from '../chart/frames'
import { IndicatorMenu } from '../chart/IndicatorMenu'
import { loadSettings, saveSettings, subscribeSettings } from '../chart/settings'
import type { Bar } from '../chart/types'
import { useDrawing } from '../chart/useDrawing'
import { FeedStatus } from '../market/FeedStatus'
import { LiveChart } from '../market/LiveChart'
import { visibleBook } from '../market/state'
import { useMarket, type Market } from '../market/useMarket'
import { prevCloseOf, type MinuteFrame } from '../market/view'
import { MarketOrderPanel } from '../order/MarketOrderPanel'
import { useHistory, type HistoryFrame } from '../stock/history'
import { HistoryEmpty } from '../stock/HistoryEmpty'
import { dailyBars, orderBook, quote } from '../stock/mock'
import { OrderBookTable } from '../stock/OrderBookTable'
import { useList, watchList } from '../stock/watch'
import type { Item } from './layout'
import { LineBlock, TextBlock } from './DecoBlock'
import { newPanes } from './layout'
import { PaneBlock } from './PaneBlock'
import { WatchBlock } from './WatchBlock'

type Props = {
  item: Item
  /** 지금 보는 종목의 시세. 종목 블록이 없는 탭에는 없다 */
  market: Market | null
  account: AccountData
  onOpenStock: (symbol: string) => void
  onFrame: (frame: Frame) => void
  /** 그림은 종목마다 한 차트에서만 그린다. 두 곳에서 그리면 서로 덮어쓴다 */
  drawable: boolean
  /** 편집 중에 고른 블록인지, 그리고 글을 적으면 저장할 곳 */
  selected?: boolean
  onText?: (text: string) => void
  /** 탭 나누기: 지금 탭이 비었는지, 안쪽 탭을 열기, 밖의 블록 넣기 */
  empty?: boolean
  onPane?: (pane: number) => void
  onTake?: () => void
}

const DAY_FRAMES = [
  { value: 'day', label: '일' },
  { value: 'week', label: '주' },
  { value: 'month', label: '월' },
] as const
const LIVE_FRAMES = [{ value: '1m', label: '1분' }, { value: '5m', label: '5분' }, ...DAY_FRAMES] as const

const useSymbol = () => useSyncExternalStore(subscribeStockView, stockView).symbol

/** 서버에서 시세를 받을 사람. 주식현황처럼 실시간 시세가 붙었고 로그인한 때만 */
function useOwner(market: Market) {
  const session = useSession()
  return market.live && session.status === 'member' ? session.me.userId : undefined
}

const NO_BARS: Bar[] = []

function ChartBlock({ item, market, onFrame, drawable }: Props & { market: Market }) {
  const followed = useSymbol()
  const symbol = item.symbol ?? followed
  const settings = useSyncExternalStore(subscribeSettings, loadSettings)
  const dark = useIsDark()
  const drawing = useDrawing(symbol)
  const { state, live } = market
  const stock = useMemo(() => quote(symbol), [symbol])
  const price = live ? (state.tick?.price ?? null) : stock.price
  const prevClose = live ? prevCloseOf(state.tick) : stock.prevClose
  const wanted = (item.frame ?? (live ? '1m' : 'day')) as Frame
  // 시세 서버가 없으면 분봉이 없다
  const frame: Frame = live || !isIntraday(wanted) ? wanted : 'day'
  const minute = isIntraday(frame)
  const { history, retry } = useHistory(useOwner(market), symbol, state.want.venue, minute ? null : (frame as HistoryFrame))
  const sampleBars = useMemo(() => (minute ? [] : aggregate(dailyBars(symbol), frame)), [symbol, frame, minute])
  const bars = history.kind === 'sample' ? sampleBars : history.kind === 'real' ? history.bars : NO_BARS
  const frameLabel = LIVE_FRAMES.find((option) => option.value === frame)?.label ?? frame
  const chart = { indicators: settings.on, extras: settings.extras, mas: settings.mas, dark, drawing: drawable ? drawing : undefined }
  const label = `${stock.name} ${frameLabel}봉 차트`

  return (
    <section className="my-chart" aria-label={`${stock.name} 차트`}>
      <header>
        <h2>{stock.name}</h2>
        {!live ? <span className="mock-tag">예시 데이터</span> : !minute && history.kind === 'sample' && <span className="mock-tag">예시 값</span>}
        {price !== null && (
          <p className={prevClose === null ? '' : changeClass(price - prevClose)}>
            {formatNumber(price)}
            {prevClose !== null && <small>{formatRate(price, prevClose)}</small>}
          </p>
        )}
        <div className="my-tools">
          <Segmented label="봉 주기" options={live ? LIVE_FRAMES : DAY_FRAMES} value={frame as (typeof LIVE_FRAMES)[number]['value']} onChange={onFrame} />
          <IndicatorMenu settings={settings} onChange={saveSettings} />
          {drawable && <DrawingMenu drawing={drawing} />}
        </div>
        <div className="my-feed">
          <FeedStatus market={market} />
        </div>
      </header>
      {minute ? (
        <LiveChart {...chart} state={state} frame={frame as MinuteFrame} onOlder={market.loadOlder} label={label} />
      ) : bars.length > 0 ? (
        <CandleChart {...chart} label={label} bars={bars} frame={frame} />
      ) : (
        <HistoryEmpty history={history} label={frameLabel} onRetry={retry} />
      )}
    </section>
  )
}

function BookBlock({ market, own }: { market: Market; own?: string }) {
  const followed = useSymbol()
  const symbol = own ?? followed
  const { state, live } = market
  const stock = useMemo(() => quote(symbol), [symbol])
  const sample = useMemo(() => orderBook(symbol), [symbol])
  if (!live) return <OrderBookTable name={stock.name} book={sample} price={stock.price} prevClose={stock.prevClose} />
  const book = visibleBook(state)
  return (
    <OrderBookTable
      name={stock.name}
      book={book}
      price={state.tick?.price ?? null}
      prevClose={prevCloseOf(state.tick)}
      ratio={book?.quantityRatio ?? null}
      empty={state.unavailable ? '받을 수 없어요' : undefined}
    />
  )
}

function OrderBlock({ market }: { market: Market }) {
  const symbol = useSymbol()
  return <MarketOrderPanel market={market} symbol={symbol} showName />
}

function LiveWatchBlock({ market, account, onOpenStock }: Props & { market: Market }) {
  const symbol = useSymbol()
  const userId = useOwner(market)
  const { tick } = market.state
  return (
    <WatchBlock
      selected={symbol}
      live={market.live && tick ? { price: tick.price, prevClose: prevCloseOf(tick) } : undefined}
      note={!market.live ? undefined : tick ? '다른 종목은 예시' : '예시'}
      quoteFor={userId === undefined ? undefined : { userId, venue: market.state.want.venue }}
      account={account}
      onSelect={onOpenStock}
    />
  )
}

function IssueBlock({ account, onOpenStock }: Props) {
  const holdings = holdingsOf(account)
  const issues = useIssues(holdings)
  return <IssueCards issues={issues} lookup={lookup} rateOf={rateOf} onOpenStock={onOpenStock} />
}

function NewsBlock({ account, onOpenStock }: Props) {
  const holdings = holdingsOf(account)
  const held = useMemo(() => holdings.map((holding) => holding.symbol), [holdings])
  const watched = useList(watchList)
  return <NewsFeed news={NEWS} lookup={lookup} sectors={SECTORS} held={held} watched={watched} lastDay={LAST_DAY} onOpenStock={onOpenStock} />
}

function CalendarBlock({ account, onOpenStock }: Props) {
  const holdings = holdingsOf(account)
  const watched = useList(watchList)
  return <EventList events={EVENTS} held={holdings.map((holding) => holding.symbol)} watched={watched} onOpenStock={onOpenStock} />
}

function AccountBlock({ item, account, onOpenStock }: Props) {
  const sample = useMemo(() => ({ balance: balance(), orders: todayOrders() }), [])
  if (account.kind === 'loading') {
    return (
      <p className="my-note sub" role="status">
        계좌를 불러오고 있어요
      </p>
    )
  }
  if (account.kind === 'failed') {
    return (
      <div className="my-note">
        <p role="alert">{account.text}</p>
        <button type="button" className="account-link" onClick={() => void reloadAccount()}>
          다시 불러오기
        </button>
      </div>
    )
  }
  if (account.kind === 'unlinked') {
    return (
      <div className="my-note">
        <p className="sub">KIS API를 연결하면 보여요</p>
        <button type="button" className="account-link" onClick={() => goPage('mypage')}>
          연결하기
        </button>
      </div>
    )
  }
  const shown = account.kind === 'live' ? account : sample
  if (item.type === 'acSum') return <AccountSummary balance={shown.balance} onRefresh={account.kind === 'live' ? reloadAccount : undefined} />
  if (item.type === 'acHold') return <HoldingsTable holdings={shown.balance.holdings} canOpen={canShowStock} onOpen={onOpenStock} />
  return shown.orders ? (
    <TodayOrders orders={shown.orders} />
  ) : (
    <p className="my-note sub" role="alert">
      오늘 주문을 불러오지 못했어요.
    </p>
  )
}

/** 종목을 따로 고른 블록은 그 종목의 시세를 따로 받는다 */
function OwnFeed({ symbol, children }: { symbol: string; children: (market: Market) => ReactNode }) {
  const { venue } = useSyncExternalStore(subscribeStockView, stockView)
  const market = useMarket(symbol, venue)
  return children(market)
}

export function Block(props: Props) {
  const { item, market } = props
  const feed = (render: (feed: Market) => ReactNode) => (item.symbol ? <OwnFeed symbol={item.symbol}>{render}</OwnFeed> : market && render(market))
  switch (item.type) {
    case 'txt':
      return <TextBlock deco={item.deco ?? {}} onText={props.onText} focused={props.selected} />
    case 'line':
      return <LineBlock deco={item.deco ?? {}} />
    case 'tabs':
      return <PaneBlock panes={item.panes ?? newPanes()} empty={props.empty} onPane={props.onPane!} onTake={props.onTake} />
    case 'chart':
      return feed((own) => <ChartBlock key={String(props.drawable)} {...props} market={own} />)
    case 'book':
      return feed((own) => <BookBlock market={own} own={item.symbol} />)
    case 'order':
      return market && <OrderBlock market={market} />
    case 'watch':
      return market && <LiveWatchBlock {...props} market={market} />
    case 'brIdx':
      return <IndexGrid indexes={INDEXES} lastDay={LAST_DAY} />
    case 'brFlow':
      return <InvestorFlows spans={FLOWS} lastDay={LAST_DAY} />
    case 'brSum':
      return <ClosingSummary indexes={INDEXES} kospi={FLOWS[0].kospi} sectorNote={SECTOR_NOTE} lastDay={LAST_DAY} />
    case 'brIssue':
      return <IssueBlock {...props} />
    case 'brNews':
      return <NewsBlock {...props} />
    case 'brCal':
      return <CalendarBlock {...props} />
    default:
      return <AccountBlock {...props} />
  }
}

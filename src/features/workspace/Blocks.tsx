// 내 탭의 블록. 다른 화면에서 쓰는 칸을 그대로 가져다 놓는다
import { useSyncExternalStore, type ReactNode } from 'react'
import { goPage } from '../../pages/routes'
import { canShowStock, stockView, subscribeStockView } from '../../pages/stockView'
import { changeClass, formatNumber, formatRate } from '../../shared/format'
import { Segmented } from '../../shared/ui/Segmented'
import { useIsDark } from '../../shared/ui/theme'
import '../account/account.css'
import { AccountSummary } from '../account/AccountSummary'
import { HoldingsTable } from '../account/HoldingsTable'
import { accountNote, reloadAccount, type AccountData } from '../account/live'
import { TodayOrders } from '../account/TodayOrders'
import { useSession } from '../auth/session'
import { Documents } from '../briefing/DocumentFeed'
import { CandleChart } from '../chart/CandleChart'
import { DrawingMenu } from '../chart/DrawingMenu'
import { isIntraday, type Frame } from '../chart/frames'
import { IndicatorMenu } from '../chart/IndicatorMenu'
import { loadSettings, saveSettings, subscribeSettings } from '../chart/settings'
import type { Bar } from '../chart/types'
import { useDrawing } from '../chart/useDrawing'
import { FeedStatus } from '../market/FeedStatus'
import { LiveChart } from '../market/LiveChart'
import { visibleBook } from '../market/state'
import { useMarket, type Market } from '../market/useMarket'
import { prevCloseOf, type MinuteFrame } from '../market/view'
import { useHistory, type HistoryFrame } from '../stock/history'
import { HistoryEmpty } from '../stock/HistoryEmpty'
import { useStockNames } from '../stock/catalog'
import { OrderBookTable } from '../stock/OrderBookTable'
import { useQuotes } from '../stock/quotes'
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

/** 서버에서 시세를 받을 사람. 실시간 연결이 없어도 로그인했으면 조회할 수 있다 */
function useOwner() {
  const session = useSession()
  return session.status === 'member' ? session.me.userId : undefined
}

const NO_BARS: Bar[] = []

function ChartBlock({ item, market, onFrame, drawable }: Props & { market: Market }) {
  const followed = useSymbol()
  const symbol = item.symbol ?? followed
  const settings = useSyncExternalStore(subscribeSettings, loadSettings)
  const dark = useIsDark()
  const drawing = useDrawing(symbol)
  const { state, live } = market
  const owner = useOwner()
  const name = useStockNames()(symbol)
  const quote = useQuotes(owner, [symbol], state.want.venue).bySymbol[symbol]
  const price = state.tick?.price ?? quote?.price ?? null
  const prevClose = prevCloseOf(state.tick) ?? quote?.prevClose ?? null
  const wanted = (item.frame ?? (live ? '1m' : 'day')) as Frame
  // 시세 서버가 없으면 분봉이 없다
  const frame: Frame = live || !isIntraday(wanted) ? wanted : 'day'
  const minute = isIntraday(frame)
  const { history, retry } = useHistory(owner, symbol, state.want.venue, minute ? null : (frame as HistoryFrame))
  const bars = history.kind === 'real' ? history.bars : NO_BARS
  const frameLabel = LIVE_FRAMES.find((option) => option.value === frame)?.label ?? frame
  const chart = { indicators: settings.on, extras: settings.extras, mas: settings.mas, dark, drawing: drawable ? drawing : undefined }
  const label = `${name} ${frameLabel}봉 차트`

  return (
    <section className="my-chart" aria-label={`${name} 차트`}>
      <header>
        <h2>{name}</h2>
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
  const name = useStockNames()(symbol)
  const book = visibleBook(state)
  return (
    <OrderBookTable
      name={name}
      book={book}
      price={state.tick?.price ?? null}
      prevClose={prevCloseOf(state.tick)}
      ratio={book?.quantityRatio ?? null}
      empty={!live ? '시세에 연결되면 보여요' : state.unavailable ? '받을 수 없어요' : undefined}
    />
  )
}

function LiveWatchBlock({ market, account, onOpenStock }: Props & { market: Market }) {
  const symbol = useSymbol()
  const userId = useOwner()
  const { tick } = market.state
  return (
    <WatchBlock
      selected={symbol}
      live={market.live && tick ? { price: tick.price, prevClose: prevCloseOf(tick) } : undefined}
      userId={userId}
      venue={market.state.want.venue}
      account={account}
      onSelect={onOpenStock}
    />
  )
}

function NewsBlock({ onOpenStock }: Props) {
  return <Documents openStock={onOpenStock} />
}
function AccountBlock({ item, account, onOpenStock }: Props) {
  if (account.kind !== 'live') {
    return (
      <div className="my-note" role={account.kind === 'failed' ? 'alert' : 'status'}>
        <p className="sub">{accountNote(account)}</p>
        {account.kind === 'failed' && (
          <button type="button" className="account-link" onClick={() => void reloadAccount()}>
            다시 불러오기
          </button>
        )}
        {account.kind === 'unlinked' && (
          <button type="button" className="account-link" onClick={() => goPage('mypage')}>
            연결하기
          </button>
        )}
      </div>
    )
  }
  if (item.type === 'acSum') return <AccountSummary balance={account.balance} onRefresh={reloadAccount} />
  if (item.type === 'acHold') return <HoldingsTable holdings={account.balance.holdings} canOpen={canShowStock} onOpen={onOpenStock} />
  return account.orders ? (
    <TodayOrders orders={account.orders} accountId={account.accountId} />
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
    case 'watch':
      return market && <LiveWatchBlock {...props} market={market} />
    case 'brNews':
      return <NewsBlock {...props} />
    default:
      return <AccountBlock {...props} />
  }
}

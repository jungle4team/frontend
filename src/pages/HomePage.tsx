import { useMemo, useState } from 'react'
import { accountNote, holdingsOf, useAccount } from '../features/account/live'
import { useSession } from '../features/auth/session'
import { listed, searchCatalog, useCatalog, useStockNames } from '../features/stock/catalog'
import { useQuotes } from '../features/stock/quotes'
import { activity } from '../features/activity/collector'
import { Documents } from '../features/briefing/DocumentFeed'
import { StockList, type StockLine } from '../features/stock/StockList'
import { StockTable, type StockRow } from '../features/stock/StockTable'
import { toggleWatch, useRecent, useWatched } from '../features/stock/watch'
import { follows } from '../features/workspace/layout'
import { getTabs, homeTab, openPicked, setTabs, useTabs } from '../features/workspace/tabs'
import { Segmented } from '../shared/ui/Segmented'
import './HomePage.css'
import { goPage } from './routes'
import { rememberStockView } from './stockView'

const MINE = [
  { value: 'watch', label: '관심' },
  { value: 'held', label: '보유' },
] as const

/** 찾은 종목은 앞의 것만 현재가를 묻는다. 서버가 한투에 묻는 횟수가 정해져 있다 */
const FOUND = 12

const NO_WATCH = { idle: '로그인하면 관심 종목을 쓸 수 있어요.', loading: '관심 종목을 불러오고 있어요.', failed: '관심 종목을 불러오지 못했어요.', ready: '관심 종목이 없어요. 위에서 종목을 찾아 ☆을 눌러 넣어 주세요.' }

export function HomePage() {
  const account = useAccount()
  const holdings = holdingsOf(account)
  const watch = useWatched()
  const recent = useRecent()
  const catalog = useCatalog()
  const nameOf = useStockNames()
  const session = useSession()
  const userId = session.status === 'member' ? session.me.userId : undefined
  const [mine, setMine] = useState<(typeof MINE)[number]['value']>('watch')
  const [query, setQuery] = useState('')
  const tabs = useTabs()

  const searching = query.trim() !== ''
  // 목록을 받은 뒤 다시 찾도록 catalog를 함께 본다
  const found = useMemo(() => (catalog.state === 'ready' ? searchCatalog(query, FOUND) : []).map((stock) => stock.symbol), [query, catalog])
  const symbols = searching ? found : mine === 'watch' ? watch.symbols : holdings.map((holding) => holding.symbol)
  const quotes = useQuotes(userId, [...new Set([...symbols, ...recent])], 'KRX')

  const open = (symbol: string) => {
    activity.view({ type: 'stock_view', symbol })
    rememberStockView({ symbol })
    const tab = homeTab(getTabs())
    if (!tab) return goPage('stock')
    setTabs({ ...getTabs(), current: tab.id })
    openPicked()
    goPage('my')
  }
  const rowOf = (symbol: string): StockRow => ({
    symbol,
    name: nameOf(symbol),
    sector: listed(symbol)?.sector?.name ?? '',
    quote: quotes.bySymbol[symbol],
    holding: holdings.find((holding) => holding.symbol === symbol),
  })
  const lineOf = (symbol: string): StockLine => {
    const quote = quotes.bySymbol[symbol]
    return { symbol, name: nameOf(symbol), price: quote?.price ?? null, prevClose: quote?.prevClose ?? 0, note: listed(symbol)?.sector?.name ?? symbol }
  }
  const empty = searching
    ? catalog.state === 'ready'
      ? '찾는 종목이 없어요.'
      : catalog.state === 'failed'
        ? '종목 목록을 받지 못했어요. 새로고침해 주세요.'
        : '종목 목록을 받고 있어요.'
    : mine === 'watch'
      ? NO_WATCH[watch.state]
      : (accountNote(account) ?? '가진 종목이 없어요.')

  return (
    <div className="home-page">
      <h1 className="sr-only">홈</h1>
      <section className="home-panel home-mine" aria-label="내 종목" data-block={mine === 'watch' ? 'watch' : 'mine'}>
        <header>
          <Segmented
            label="내 종목 고르기"
            options={MINE}
            value={mine}
            onChange={(next) => {
              setMine(next)
              setQuery('')
            }}
          />
          <div className="home-tools">
            {tabs.list.length > 0 && (
              <label className="home-open">
                종목을 누르면
                <select aria-label="홈에서 종목을 누르면 열 화면" value={homeTab(tabs)?.id ?? ''} onChange={(event) => setTabs({ ...tabs, home: Number(event.target.value) || undefined })}>
                  <option value="">상세 창</option>
                  {tabs.list.map((tab) => {
                    const able = tab.items.some(follows)
                    return (
                      <option key={tab.id} value={tab.id} disabled={!able}>
                        {tab.name} 탭{able ? '' : ' (종목 블록 없음)'}
                      </option>
                    )
                  })}
                </select>
              </label>
            )}
            <input type="search" value={query} placeholder="종목 이름이나 코드" aria-label="종목 찾기" autoComplete="off" onChange={(event) => setQuery(event.target.value)} />
          </div>
        </header>
        {watch.problem && (
          <p className="home-problem" role="alert">
            {watch.problem}
          </p>
        )}
        <StockTable rows={symbols.map(rowOf)} held={mine === 'held' && !searching} empty={empty} watched={watch.symbols} onOpen={open} onToggle={(symbol) => void toggleWatch(symbol)} />
      </section>
      <div className="home-side">
        <section className="home-panel home-recent" aria-labelledby="recent-title">
          <header>
            <h2 id="recent-title">최근 본</h2>
          </header>
          <StockList items={recent.map(lineOf)} empty="종목을 열어 보면 여기에 쌓여요" watched={watch.symbols} onOpen={open} onToggle={(symbol) => void toggleWatch(symbol)} />
        </section>
        <Documents openStock={open} compact />
      </div>
    </div>
  )
}

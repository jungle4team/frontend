import { useMemo, useState, type ReactNode } from 'react'
import { holdingsOf, useAccount } from '../features/account/live'
import { activity } from '../features/activity/collector'
import { IndexStrip } from '../features/briefing/IndexStrip'
import { INDEXES, NEWS } from '../features/briefing/mock'
import { NewsList } from '../features/briefing/NewsList'
import { allRows, sectorsOf, type Row } from '../features/screener/rank'
import { RankTable } from '../features/screener/RankTable'
import { SectorList } from '../features/screener/SectorList'
import { StockList, type StockLine } from '../features/stock/StockList'
import { recentList, toggled, useList, watchList } from '../features/stock/watch'
import { follows } from '../features/workspace/layout'
import { getTabs, homeTab, openPicked, setTabs, useTabs } from '../features/workspace/tabs'
import { changeClass, formatSigned } from '../shared/format'
import { Segmented } from '../shared/ui/Segmented'
import './HomePage.css'
import { goPage } from './routes'
import { canShowStock, rememberStockView } from './stockView'

const MINE = [
  { value: 'watch', label: '관심' },
  { value: 'held', label: '보유' },
] as const

export function HomePage() {
  const rows = useMemo(() => allRows(), [])
  const sectors = useMemo(() => sectorsOf(rows), [rows])
  const bySymbol = useMemo(() => new Map(rows.map((row) => [row.symbol, row])), [rows])
  const account = useAccount()
  const holdings = holdingsOf(account)
  const watched = useList(watchList)
  const recent = useList(recentList)
  const [mine, setMine] = useState<(typeof MINE)[number]['value']>('watch')
  const [sector, setSector] = useState<string | null>(null)
  const tabs = useTabs()

  const open = (symbol: string) => {
    rememberStockView({ symbol })
    const tab = homeTab(getTabs())
    if (!tab) return goPage('stock')
    setTabs({ ...getTabs(), current: tab.id })
    openPicked()
    goPage('my')
  }
  const toggle = (symbol: string) => watchList.set(toggled(watchList.get(), symbol))
  const line = (row: Row, note: ReactNode): StockLine => ({ ...row, note })
  const linesOf = (symbols: string[]) => symbols.flatMap((symbol) => bySymbol.get(symbol) ?? []).map((row) => line(row, row.sector))
  const held = holdings.map((holding): StockLine => {
    const note = (
      <>
        {holding.quantity}주 <span className={changeClass(holding.evaluationPnlKrw)}>{formatSigned(holding.evaluationPnlKrw)}</span>
      </>
    )
    const row = bySymbol.get(holding.symbol)
    if (account.kind === 'sample' && row) return line(row, note)
    // 실제 계좌는 조회한 값을 그대로 쓴다. 예시 흐름선은 붙이지 않는다
    return {
      symbol: holding.symbol,
      name: holding.name,
      price: holding.currentPriceKrw,
      prevClose: holding.currentPriceKrw / (1 + holding.dayChangePct / 100),
      closes: [],
      note,
      outside: !canShowStock(holding.symbol),
    }
  })
  const heldEmpty =
    account.kind === 'unlinked'
      ? 'KIS API를 연결하면 보유 종목이 보여요'
      : account.kind === 'loading'
        ? '계좌를 불러오고 있어요'
        : account.kind === 'failed'
          ? account.text
          : '보유 종목이 없어요'

  // 관심과 보유 종목의 소식을 먼저 보여 주고, 없으면 새 소식
  const mineSymbols = useMemo(() => [...new Set([...watched, ...holdings.map((holding) => holding.symbol)])], [watched, holdings])
  const ownNews = NEWS.filter((news) => news.symbols.some((symbol) => mineSymbols.includes(symbol)))

  return (
    <div className="home-page">
      <h1 className="sr-only">홈</h1>
      <div className="home-index">
        <IndexStrip indexes={INDEXES} onOpen={() => goPage('briefing')} />
      </div>
      <div className="home-left">
        <section className="home-panel home-mine" aria-label="내 종목" data-block={mine !== 'watch' && account.kind === 'live' ? 'mine' : undefined}>
          <header>
            <Segmented label="내 종목 고르기" options={MINE} value={mine} onChange={setMine} />
            {(mine === 'watch' || account.kind === 'sample') && <span className="mock-tag">예시 데이터</span>}
          </header>
          <StockList
            items={mine === 'watch' ? linesOf(watched) : held}
            empty={mine === 'watch' ? '표의 ☆을 누르면 여기에 담겨요' : heldEmpty}
            watched={watched}
            onOpen={symbol => {
              open(symbol)
              if (mine !== 'watch' && account.kind === 'live' && !homeTab(getTabs())) activity.view({ type: 'stock_view', symbol })
            }}
            onToggle={toggle}
          />
        </section>
        <section className="home-panel home-recent" aria-labelledby="recent-title">
          <header>
            <h2 id="recent-title">최근 본</h2>
          </header>
          <StockList items={linesOf(recent)} empty="종목을 열어 보면 여기에 쌓여요" watched={watched} onOpen={open} onToggle={toggle} />
        </section>
      </div>
      <div className="home-rank">
        <RankTable
          rows={rows}
          sector={sector}
          onClearSector={() => setSector(null)}
          watched={watched}
          mine={mineSymbols}
          onToggle={toggle}
          onOpen={open}
          tools={
            tabs.list.length > 0 && (
              <label className="rank-open">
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
            )
          }
        />
      </div>
      <div className="home-side">
        <SectorList sectors={sectors} selected={sector} onSelect={(name) => setSector((now) => (now === name ? null : name))} />
        <NewsList
          title={ownNews.length ? '내 종목 소식' : '새 소식'}
          items={(ownNews.length ? ownNews : NEWS).slice(0, 10)}
          nameOf={(symbol) => bySymbol.get(symbol)?.name}
          onOpenStock={open}
          onAll={() => goPage('briefing')}
        />
      </div>
    </div>
  )
}

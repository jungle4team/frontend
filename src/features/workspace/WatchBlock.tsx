// 내 탭의 관심 종목 블록: 관심·보유·최근·순위와 종목 찾기
import { useId, useMemo, useState } from 'react'
import { changeClass, formatNumber, formatRate, formatSigned } from '../../shared/format'
import { holdingsOf, type AccountData } from '../account/live'
import { allRows } from '../screener/rank'
import { useQuotes } from '../stock/quotes'
import { StarButton } from '../stock/StarButton'
import { recentList, toggled, useList, watchList } from '../stock/watch'
import '../stock/Watchlist.css'
import './WatchBlock.css'
import { pickRows, RANKS, WATCH_TABS, type Rank, type WatchTab } from './watchList'

type Props = {
  selected: string
  /** 지금 보는 종목의 시세. 있으면 그 줄만 이 값을 적는다 */
  live?: { price: number; prevClose: number | null }
  note?: string
  /** 있으면 '관심' 목록은 서버 시세를 적는다. 순위·검색 등 다른 목록은 예시 값이다 */
  quoteFor?: { userId: number; venue: 'KRX' | 'NXT' | 'INTEGRATED' }
  account: AccountData
  onSelect: (symbol: string) => void
}

const EMPTY = { watch: '관심 종목이 없어요.', held: '보유 종목이 없어요.', recent: '종목을 열어 보면 여기에 쌓여요.', rank: '' }

export function WatchBlock({ selected, live, note, quoteFor, account, onSelect }: Props) {
  const title = useId()
  const [tab, setTab] = useState<WatchTab>('watch')
  const [rank, setRank] = useState<Rank>('up')
  const [query, setQuery] = useState('')
  const rows = useMemo(() => allRows(), [])
  const watched = useList(watchList)
  const recent = useList(recentList)
  const holdings = holdingsOf(account)
  const held = holdings.map((holding) => holding.symbol)
  const lines = pickRows(rows, { tab, rank, query, watched, held, recent })
  const searching = query.trim() !== ''
  const quotes = useQuotes(tab === 'watch' && !searching ? quoteFor?.userId : undefined, watched, quoteFor?.venue ?? 'KRX')
  const empty = searching
    ? '찾는 종목이 없어요.'
    : tab === 'held' && account.kind === 'unlinked'
      ? 'KIS API를 연결하면 보유 종목이 보여요.'
      : tab === 'held' && account.kind === 'loading'
        ? '계좌를 불러오고 있어요.'
        : tab === 'held' && account.kind === 'failed'
          ? account.text
          : EMPTY[tab]

  const pickers = <T extends string>(label: string, options: readonly { value: T; label: string }[], value: T | null, onPick: (value: T) => void) => (
    <div className="my-pickers" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onPick(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  )

  return (
    <section className="watchlist my-watch" aria-labelledby={title}>
      <h2 id={title} className="my-watch-title">
        관심 종목 {note && quotes.kind === 'sample' && <span className="mock-tag">{note}</span>}
      </h2>
      {pickers('목록 고르기', WATCH_TABS, searching ? null : tab, (next) => {
        setTab(next)
        setQuery('')
      })}
      <input type="search" value={query} placeholder="종목 이름이나 코드" aria-label="종목 검색" autoComplete="off" onChange={(event) => setQuery(event.target.value)} />
      {tab === 'rank' && !searching && pickers('순위 기준', RANKS, rank, setRank)}
      {lines.length === 0 ? (
        <p className="sub">{empty}</p>
      ) : (
        <ul>
          {lines.map(({ symbol, row }) => {
            const holding = holdings.find((each) => each.symbol === symbol)
            const name = row?.name ?? holding?.name ?? symbol
            const got = quotes.kind === 'live' ? quotes.bySymbol[symbol] : undefined
            const shown = symbol === selected && live ? { price: live.price, prevClose: live.prevClose ?? got?.prevClose ?? row?.prevClose } : quotes.kind === 'live' ? got : row
            // 서버 값을 쓰는데 아직 못 받은 종목은 예시로 채우지 않는다
            const unknown = quotes.kind === 'live' && !shown
            return (
              <li key={symbol}>
                {/* 예시 값에 없는 종목은 열 수 없다 */}
                <button type="button" className="line" aria-current={symbol === selected} disabled={!row} onClick={() => onSelect(symbol)}>
                  <span className="name">{name}</span>
                  <span className="price">{unknown ? '–' : formatNumber(shown?.price ?? holding?.currentPriceKrw ?? 0)}</span>
                  <span className="code sub">
                    {tab === 'held' && holding && !searching ? (
                      <>
                        {holding.quantity}주 <span className={changeClass(holding.evaluationPnlKrw)}>{formatSigned(holding.evaluationPnlKrw)}</span>
                      </>
                    ) : (
                      symbol
                    )}
                  </span>
                  {shown?.prevClose !== undefined && <span className={`rate ${changeClass(shown.price - shown.prevClose)}`}>{formatRate(shown.price, shown.prevClose)}</span>}
                </button>
                <StarButton name={name} on={watched.includes(symbol)} onClick={() => watchList.set(toggled(watchList.get(), symbol))} />
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

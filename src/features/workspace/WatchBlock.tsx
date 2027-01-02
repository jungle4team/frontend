// 내 탭의 관심 종목 블록: 관심·보유·최근과 종목 찾기. 값은 서버의 현재가와 내 계좌다
import { useId, useMemo, useState } from 'react'
import { changeClass, formatNumber, formatRate, formatSigned } from '../../shared/format'
import { accountNote, holdingsOf, type AccountData } from '../account/live'
import { searchCatalog, useCatalog, useStockNames } from '../stock/catalog'
import { useQuotes } from '../stock/quotes'
import { StarButton } from '../stock/StarButton'
import { toggleWatch, useRecent, useWatched } from '../stock/watch'
import '../stock/Watchlist.css'
import './WatchBlock.css'

const TABS = [
  { value: 'watch', label: '관심' },
  { value: 'held', label: '보유' },
  { value: 'recent', label: '최근' },
] as const
type Tab = (typeof TABS)[number]['value']

/** 찾은 종목 가운데 보여 줄 수. 줄마다 현재가를 따로 묻는다 */
const FOUND = 12

type Props = {
  selected: string
  /** 지금 보는 종목의 실시간 시세. 있으면 그 줄은 이 값을 적는다 */
  live?: { price: number; prevClose: number | null }
  /** 서버에서 현재가를 받을 사람 */
  userId?: number
  venue: 'KRX' | 'NXT' | 'INTEGRATED'
  account: AccountData
  onSelect: (symbol: string) => void
}

export function WatchBlock({ selected, live, userId, venue, account, onSelect }: Props) {
  const title = useId()
  const [tab, setTab] = useState<Tab>('watch')
  const [query, setQuery] = useState('')
  const watch = useWatched()
  const recent = useRecent()
  const catalog = useCatalog()
  const nameOf = useStockNames()
  const holdings = holdingsOf(account)
  const searching = query.trim() !== ''
  // 목록을 받은 뒤 다시 찾도록 catalog를 함께 본다
  const found = useMemo(() => (catalog.state === 'ready' ? searchCatalog(query, FOUND) : []).map((stock) => stock.symbol), [query, catalog])
  const symbols = searching ? found : tab === 'watch' ? watch.symbols : tab === 'held' ? holdings.map((holding) => holding.symbol) : recent
  const quotes = useQuotes(userId, symbols, venue)
  const empty = searching
    ? catalog.state === 'ready'
      ? '찾는 종목이 없어요.'
      : '종목 목록을 받지 못했어요.'
    : tab === 'held'
      ? (accountNote(account) ?? '보유 종목이 없어요.')
      : tab === 'recent'
        ? '종목을 열어 보면 여기에 쌓여요.'
        : watch.state === 'failed'
          ? '관심 종목을 불러오지 못했어요.'
          : '관심 종목이 없어요.'

  return (
    <section className="watchlist my-watch" aria-labelledby={title}>
      <h2 id={title} className="my-watch-title">
        관심 종목
      </h2>
      <div className="my-pickers" role="group" aria-label="목록 고르기">
        {TABS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={!searching && option.value === tab}
            onClick={() => {
              setTab(option.value)
              setQuery('')
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
      <input type="search" value={query} placeholder="종목 이름이나 코드" aria-label="종목 검색" autoComplete="off" onChange={(event) => setQuery(event.target.value)} />
      {watch.problem && <p role="alert">{watch.problem}</p>}
      {symbols.length === 0 ? (
        <p className="sub">{empty}</p>
      ) : (
        <ul>
          {symbols.map((symbol) => {
            const holding = holdings.find((each) => each.symbol === symbol)
            const quote = quotes.bySymbol[symbol]
            const now = symbol === selected && live ? { price: live.price, prevClose: live.prevClose ?? quote?.prevClose } : quote
            const price = now?.price ?? holding?.currentPriceKrw
            return (
              <li key={symbol}>
                <button type="button" className="line" aria-current={symbol === selected} onClick={() => onSelect(symbol)}>
                  <span className="name">{nameOf(symbol)}</span>
                  <span className="price">{price === undefined ? '–' : formatNumber(price)}</span>
                  <span className="code sub">
                    {tab === 'held' && holding && !searching ? (
                      <>
                        {holding.quantity}주 <span className={changeClass(holding.evaluationPnlKrw)}>{formatSigned(holding.evaluationPnlKrw)}</span>
                      </>
                    ) : (
                      symbol
                    )}
                  </span>
                  {now?.prevClose !== undefined && <span className={`rate ${changeClass(now.price - now.prevClose)}`}>{formatRate(now.price, now.prevClose)}</span>}
                </button>
                <StarButton name={nameOf(symbol)} on={watch.symbols.includes(symbol)} onClick={() => void toggleWatch(symbol)} />
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

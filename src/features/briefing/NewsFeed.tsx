// 뉴스·공시 원문 피드: 찾기, 거르기, 날짜별 목록
import { useState } from 'react'
import { Icon } from '../../shared/ui/Icon'
import { dateRange, FIRST_FILTER, filterNews, monthDay, shiftDate, weekday, type Filter, type Lookup, type Period } from './feed'
import { Toggles } from './Toggles'
import type { News } from './types'
import './Briefing.css'

const PAGE = 15
const SEARCH = 'M11 5a6 6 0 1 0 0 12a6 6 0 0 0 0-12zM20 20l-4.5-4.5'

const KINDS = [
  { value: '전체', label: '전체' },
  { value: '기사', label: '기사' },
  { value: '공시', label: '공시' },
] as const
const SCOPES = [
  { value: '전체', label: '전체' },
  { value: '보유', label: '보유' },
  { value: '관심', label: '관심' },
] as const

type Props = {
  news: News[]
  lookup: Lookup
  sectors: string[]
  held: string[]
  watched: string[]
  lastDay: string
  onOpenStock: (symbol: string) => void
}

export function NewsFeed({ news, lookup, sectors, held, watched, lastDay, onOpenStock }: Props) {
  const [filter, setFilter] = useState<Filter>(FIRST_FILTER)
  const [limit, setLimit] = useState(PAGE)
  const [open, setOpen] = useState<string | null>(null)

  const change = (next: Partial<Filter>) => {
    setFilter({ ...filter, ...next })
    setLimit(PAGE)
  }
  const pickPeriod = (period: Period) => {
    // 직접 고르기를 처음 누르면 지난 한 주를 채워 둔다
    if (period === 'custom' && !filter.from) change({ period, from: shiftDate(lastDay, -7), to: lastDay })
    else change({ period })
  }
  const found = filterNews(news, filter, { lookup, held, watched, lastDay })
  const [from] = dateRange(filter, lastDay)
  const periods: { value: Period; label: string }[] = [
    { value: 'all', label: '기간 전체' },
    { value: 'today', label: monthDay(lastDay) },
    { value: '1w', label: '최근 1주' },
    { value: '1m', label: '최근 1개월' },
    { value: '3m', label: '최근 3개월' },
    { value: 'custom', label: '직접 고르기' },
  ]

  return (
    <section className="br-panel br-feed-panel" aria-labelledby="br-news-title">
      <header>
        <h2 id="br-news-title">뉴스·공시</h2>
        <span className="br-meta sub" role="status">
          {found.length}건
        </span>
      </header>
      <label className="br-find">
        <Icon d={SEARCH} />
        <input type="search" value={filter.query} onChange={(e) => change({ query: e.target.value })} placeholder="종목명, 코드, 키워드" aria-label="기사와 공시 찾기" autoComplete="off" />
      </label>
      <div className="br-controls">
        <Toggles label="종류" options={KINDS} value={filter.kind} onChange={(kind) => change({ kind })} />
        <Toggles label="종목" options={SCOPES} value={filter.scope} onChange={(scope) => change({ scope })} />
        <select value={filter.sector} onChange={(e) => change({ sector: e.target.value })} aria-label="업종">
          <option value="">업종 전체</option>
          {sectors.map((sector) => (
            <option key={sector}>{sector}</option>
          ))}
        </select>
        <select value={filter.period} onChange={(e) => pickPeriod(e.target.value as Period)} aria-label="기간">
          {periods.map((period) => (
            <option key={period.value} value={period.value}>
              {period.label}
            </option>
          ))}
        </select>
        {filter.period === 'custom' && (
          <span className="br-dates">
            <input type="date" value={from} max={lastDay} onChange={(e) => change({ from: e.target.value })} aria-label="시작일" />~
            <input type="date" value={filter.to} max={lastDay} onChange={(e) => change({ to: e.target.value })} aria-label="마지막 날" />
          </span>
        )}
        <button type="button" className="br-sort sub" title="누르면 순서를 바꿔요" onClick={() => change({ oldestFirst: !filter.oldestFirst })}>
          {filter.oldestFirst ? '오래된순' : '최신순'} ↕
        </button>
      </div>
      {found.length === 0 ? (
        <div className="br-empty sub">
          조건에 맞는 기사나 공시가 없어요.
          <button type="button" className="br-link" onClick={() => change(FIRST_FILTER)}>
            거르기 지우기
          </button>
        </div>
      ) : (
        <ul className="br-list">
          {found.slice(0, limit).map((item, i) => (
            <li key={item.id}>
              {found[i - 1]?.date !== item.date && (
                <h3 className="br-day">
                  {monthDay(item.date)} ({weekday(item.date)})
                </h3>
              )}
              <div className="br-item">
                <button type="button" aria-expanded={open === item.id} onClick={() => setOpen(open === item.id ? null : item.id)}>
                  <time className="sub">{item.time}</time>
                  <em className={item.kind === '공시' ? 'filing' : 'sub'}>{item.kind}</em>
                  <span>{item.title}</span>
                </button>
                <span className="br-chips">
                  {item.symbols.slice(0, 2).map((symbol) => {
                    const stock = lookup(symbol)
                    return stock ? (
                      <button key={symbol} type="button" onClick={() => onOpenStock(symbol)}>
                        {stock.name}
                      </button>
                    ) : null
                  })}
                  {item.symbols.length > 2 && <small className="sub">+{item.symbols.length - 2}</small>}
                </span>
                <small className="br-source sub">{item.source}</small>
                {open === item.id && <p className="br-text sub">{item.text}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {found.length > limit && (
        <button type="button" className="br-all" onClick={() => setLimit(limit + PAGE)}>
          더 보기, {found.length - limit}건 남음
        </button>
      )}
    </section>
  )
}

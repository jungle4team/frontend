import { useMemo, useState, type ReactNode } from 'react'
import { changeClass, formatNumber, formatRate, formatSigned } from '../../shared/format'
import { Spark } from '../../shared/ui/Spark'
import { StarButton } from '../stock/StarButton'
import { filterRows, formatEok, LOW_FIRST, sortRows, type Market, type Row, type SortKey } from './rank'
import './RankTable.css'

type Column = { key: Exclude<SortKey, 'name'>; label: string; show: (row: Row) => ReactNode }

const COLUMNS: Column[] = [
  { key: 'price', label: '현재가', show: (row) => formatNumber(row.price) },
  { key: 'changePct', label: '등락률', show: (row) => <span className={changeClass(row.changePct)}>{formatRate(row.price, row.prevClose)}</span> },
  { key: 'valueEok', label: '거래대금', show: (row) => formatEok(row.valueEok) },
  { key: 'volume', label: '거래량', show: (row) => `${formatNumber(Math.round(row.volume / 1e4))}만주` },
  { key: 'capEok', label: '시가총액', show: (row) => formatEok(row.capEok) },
  { key: 'per', label: 'PER', show: (row) => row.per?.toFixed(1) ?? '–' },
  { key: 'pbr', label: 'PBR', show: (row) => row.pbr.toFixed(1) },
  { key: 'high52Pct', label: '52주 최고 대비', show: (row) => `${formatSigned(row.high52Pct - 100, 1)}%` },
]

/** 지금 늘어놓은 기준을 말로. 큰 것부터, 작은 것부터 순서 */
const SAY: Record<SortKey, [string, string]> = {
  name: ['이름 거꾸로', '이름순'],
  price: ['비싼 순', '싼 순'],
  changePct: ['급상승', '급하락'],
  valueEok: ['거래대금 많은 순', '거래대금 적은 순'],
  volume: ['거래량 많은 순', '거래량 적은 순'],
  capEok: ['시가총액 큰 순', '시가총액 작은 순'],
  per: ['PER 높은 순', 'PER 낮은 순'],
  pbr: ['PBR 높은 순', 'PBR 낮은 순'],
  high52Pct: ['52주 최고에 가까운 순', '52주 최고에서 먼 순'],
}

const MARKETS: { value: Market; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'KOSPI', label: '코스피' },
  { value: 'KOSDAQ', label: '코스닥' },
]

type Props = {
  rows: Row[]
  /** 업종 목록에서 고른 업종. 없으면 null */
  sector: string | null
  onClearSector: () => void
  watched: string[]
  onToggle: (symbol: string) => void
  onOpen: (symbol: string) => void
}

export function RankTable({ rows, sector, onClearSector, watched, onToggle, onOpen }: Props) {
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: 'valueEok', descending: true })
  const [market, setMarket] = useState<Market>('all')
  const [query, setQuery] = useState('')
  const shown = useMemo(
    () => sortRows(filterRows(rows, { market, sector, query }), sort.key, sort.descending),
    [rows, market, sector, query, sort],
  )
  const searching = query.trim() !== ''

  const sortBy = (key: SortKey) =>
    setSort((now) => ({ key, descending: now.key === key ? !now.descending : !LOW_FIRST.has(key) }))
  const ariaSort = (key: SortKey) => (sort.key !== key ? undefined : sort.descending ? 'descending' : 'ascending')

  return (
    <section className="home-panel rank" aria-labelledby="rank-title">
      <div className="rank-top">
        <h2 id="rank-title">순위</h2>
        <span className="sub">{searching ? '검색 결과' : SAY[sort.key][sort.descending ? 0 : 1]}</span>
        {sector && !searching && (
          <button type="button" className="rank-tag" aria-label={`${sector} 거르기 지우기`} onClick={onClearSector}>
            {sector} ×
          </button>
        )}
        <span className="sub">{shown.length}종목</span>
        <input
          type="search"
          value={query}
          placeholder="종목 이름이나 코드"
          aria-label="종목 찾기"
          autoComplete="off"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing || !shown[0]) return
            event.preventDefault()
            event.currentTarget.blur() // 커서를 빼야 Esc 한 번에 상세 창이 닫힌다
            onOpen(shown[0].symbol)
          }}
        />
      </div>
      <div className="rank-scroll">
        <table>
          <thead>
            <tr>
              <th className="c-n">
                <span className="sr-only">순번</span>
              </th>
              <th className="c-name" aria-sort={ariaSort('name')}>
                <button type="button" className="sort" onClick={() => sortBy('name')}>
                  종목
                </button>
                <span className="rank-markets" role="group" aria-label="시장">
                  {MARKETS.map((item) => (
                    <button key={item.value} type="button" aria-pressed={market === item.value} onClick={() => setMarket(item.value)}>
                      {item.label}
                    </button>
                  ))}
                </span>
              </th>
              {COLUMNS.map((column) => (
                <th key={column.key} className={`c-${column.key}`} aria-sort={ariaSort(column.key)}>
                  <button type="button" className="sort" onClick={() => sortBy(column.key)}>
                    {column.label}
                  </button>
                </th>
              ))}
              <th className="c-spark">30일</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr className="none">
                <td colSpan={COLUMNS.length + 3}>{searching ? '찾는 종목이 없어요' : '맞는 종목이 없어요'}</td>
              </tr>
            )}
            {shown.map((row, i) => (
              // 줄 어디를 눌러도 열린다. 키보드로는 종목 이름 단추를 쓴다
              <tr
                key={row.symbol}
                onClick={(event) => {
                  if (!(event.target as Element).closest('button')) onOpen(row.symbol)
                }}
              >
                <td className="c-n">{i + 1}</td>
                <td className="c-name">
                  <span className="rank-name">
                    <StarButton name={row.name} on={watched.includes(row.symbol)} onClick={() => onToggle(row.symbol)} />
                    <button type="button" onClick={() => onOpen(row.symbol)}>
                      <b>{row.name}</b>
                      <small className="sub">{row.sector}</small>
                    </button>
                  </span>
                </td>
                {COLUMNS.map((column) => (
                  <td key={column.key} className={`c-${column.key}`}>
                    {column.show(row)}
                  </td>
                ))}
                <td className="c-spark">
                  <Spark values={row.closes} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

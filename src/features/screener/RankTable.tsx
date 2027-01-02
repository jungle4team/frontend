import { useMemo, useState, type ReactNode } from 'react'
import { changeClass, formatNumber, formatRate, formatSigned } from '../../shared/format'
import { Segmented } from '../../shared/ui/Segmented'
import { Spark } from '../../shared/ui/Spark'
import { splitFound, useStockSearch } from '../stock/search'
import { StarButton } from '../stock/StarButton'
import { ConditionBar, type Screen } from './ConditionBar'
import { CONDITIONS, passes } from './conditions'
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

/** 조건검색에서 그 조건을 넣었을 때만 보이는 칸 */
const EXTRA: Column[] = [
  { key: 'dividendPct', label: '배당수익률', show: (row) => `${row.dividendPct.toFixed(1)}%` },
  {
    key: 'foreignEok',
    label: '외국인 순매수',
    show: (row) => <span className={changeClass(row.foreignEok)}>{`${row.foreignEok > 0 ? '+' : row.foreignEok < 0 ? '−' : ''}${formatEok(Math.abs(row.foreignEok))}`}</span>,
  },
  { key: 'rsi', label: 'RSI', show: (row) => row.rsi?.toFixed(0) ?? '–' },
  { key: 'ma20Pct', label: '20일선 대비', show: (row) => `${formatSigned(row.ma20Pct - 100, 1)}%` },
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
  dividendPct: ['배당 높은 순', '배당 낮은 순'],
  foreignEok: ['외국인이 많이 산 순', '외국인이 많이 판 순'],
  rsi: ['RSI 높은 순', 'RSI 낮은 순'],
  ma20Pct: ['20일선보다 위인 순', '20일선보다 아래인 순'],
}

const MODES = [
  { value: 'rank', label: '순위' },
  { value: 'screen', label: '조건검색' },
] as const

const DEFAULT_SORT: { key: SortKey; descending: boolean } = { key: 'valueEok', descending: true }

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
  /** 관심과 보유 종목. 조건검색에서 이 안에서만 볼 수 있다 */
  mine: string[]
  onToggle: (symbol: string) => void
  onOpen: (symbol: string) => void
  /** 찾기 칸 왼쪽에 놓는 것 */
  tools?: ReactNode
}

export function RankTable({ rows, sector, onClearSector, watched, mine, onToggle, onOpen, tools }: Props) {
  const [mode, setMode] = useState<(typeof MODES)[number]['value']>('rank')
  const [screen, setScreen] = useState<Screen>({ conditions: [], any: false, onlyMine: false })
  const [picked, setSort] = useState(DEFAULT_SORT)
  const [market, setMarket] = useState<Market>('all')
  const [query, setQuery] = useState('')
  const searching = query.trim() !== ''
  const screening = mode === 'screen' && !searching
  const found = useStockSearch(query)

  const columns = screening
    ? [...COLUMNS, ...EXTRA.filter((column) => screen.conditions.some((c) => CONDITIONS[c.key].column === column.key))]
    : COLUMNS
  // 조건을 빼서 그 칸이 사라지면 처음 순서로 돌아간다
  const sort = picked.key === 'name' || columns.some((column) => column.key === picked.key) ? picked : DEFAULT_SORT
  // 조건에 쓴 칸은 표가 좁아도 감추지 않는다
  const used = screening ? screen.conditions.map((c) => CONDITIONS[c.key].column) : []
  const cellClass = (key: SortKey) => `c-${key}${(used as SortKey[]).includes(key) ? ' keep' : ''}`

  const { shown, others } = useMemo(() => {
    let list = filterRows(rows, { market, sector, query })
    if (screening) {
      if (screen.onlyMine) list = list.filter((row) => mine.includes(row.symbol))
      list = list.filter((row) => passes(row, screen.conditions, screen.any))
    }
    const merged = splitFound(list, rows, found.stocks)
    return { shown: sortRows(merged.rows, sort.key, sort.descending), others: merged.others }
  }, [rows, market, sector, query, screening, screen, mine, sort.key, sort.descending, found.stocks])

  const sortBy = (key: SortKey) =>
    setSort({ key, descending: sort.key === key ? !sort.descending : !LOW_FIRST.has(key) })
  const ariaSort = (key: SortKey) => (sort.key !== key ? undefined : sort.descending ? 'descending' : 'ascending')

  return (
    <section className="home-panel rank" aria-labelledby="rank-title">
      <div className="rank-top">
        <h2 id="rank-title" className="sr-only">
          종목 순위와 조건검색
        </h2>
        <Segmented label="보기 고르기" options={MODES} value={mode} onChange={setMode} />
        <span className="sub">{searching ? (found.state === 'failed' ? '예시 종목에서만 찾았어요' : '검색 결과') : SAY[sort.key][sort.descending ? 0 : 1]}</span>
        {sector && !searching && (
          <button type="button" className="rank-tag" aria-label={`${sector} 거르기 지우기`} onClick={onClearSector}>
            {sector} ×
          </button>
        )}
        <span className="sub">{shown.length + others.length}종목</span>
        <div className="rank-end">
          {tools}
          <input
            type="search"
            value={query}
            maxLength={100}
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
      </div>
      {screening && <ConditionBar screen={screen} onChange={setScreen} />}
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
              {columns.map((column) => (
                <th key={column.key} className={cellClass(column.key)} aria-sort={ariaSort(column.key)}>
                  <button type="button" className="sort" onClick={() => sortBy(column.key)}>
                    {column.label}
                  </button>
                </th>
              ))}
              <th className="c-spark">30일</th>
            </tr>
          </thead>
          <tbody>
            {shown.length + others.length === 0 && (
              <tr className="none">
                <td colSpan={columns.length + 3}>{found.state === 'loading' ? '찾는 중이에요' : searching ? '찾는 종목이 없어요' : '맞는 종목이 없어요'}</td>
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
                {columns.map((column) => (
                  <td key={column.key} className={cellClass(column.key)}>
                    {column.show(row)}
                  </td>
                ))}
                <td className="c-spark">
                  <Spark values={row.closes} />
                </td>
              </tr>
            ))}
            {others.length > 0 && (
              <tr className="more-title">
                <td colSpan={2}>시세 연결 전인 종목</td>
              </tr>
            )}
            {others.map((stock) => (
              // 시세가 없는 종목은 열지 않는다. 지어낸 값을 진짜 종목에 붙이지 않는다
              <tr key={stock.symbol} className="more">
                <td className="c-n" />
                <td className="c-name">
                  <span className="rank-name">
                    <b>{stock.name}</b>
                    <small className="sub">
                      {stock.symbol} {stock.sector?.name}
                    </small>
                  </span>
                </td>
                {columns.map((column) => (
                  <td key={column.key} className={cellClass(column.key)}>
                    –
                  </td>
                ))}
                <td className="c-spark" />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

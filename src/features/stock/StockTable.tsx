import { useState, type ReactNode } from 'react'
import { changeClass, formatNumber, formatRate, formatSigned } from '../../shared/format'
import type { Holding } from '../account/types'
import type { Quote } from './quotes'
import { StarButton } from './StarButton'
import './StockTable.css'

export type StockRow = { symbol: string; name: string; sector: string; quote?: Quote; holding?: Holding }

type Column = { key: string; label: string; value: (row: StockRow) => number | undefined; cell: (row: StockRow, value: number) => ReactNode }

const gap = (row: StockRow, from: number | undefined) => (row.quote && from ? (row.quote.price / from - 1) * 100 : undefined)
const percent = (value: number) => `${formatSigned(value, 1)}%`

/** 조, 억으로 줄여 적는다 */
export const shortWon = (won: number) => (won >= 1e12 ? `${(won / 1e12).toFixed(2)}조` : `${formatNumber(Math.round(won / 1e8))}억`)

const PRICE: Column = { key: 'price', label: '현재가', value: ({ quote }) => quote?.price, cell: (_, value) => formatNumber(value) }
const RATE: Column = {
  key: 'rate',
  label: '등락률',
  value: ({ quote }) => quote && (quote.price / quote.prevClose - 1) * 100,
  cell: ({ quote }, value) => <span className={changeClass(value)}>{formatRate(quote!.price, quote!.prevClose)}</span>,
}
const VOLUME: Column = { key: 'volume', label: '거래량', value: ({ quote }) => quote?.volume, cell: (_, value) => formatNumber(value) }
const CAP: Column = { key: 'cap', label: '시가총액', value: ({ quote }) => quote?.marketCap, cell: (_, value) => shortWon(value) }
const HIGH: Column = { key: 'high', label: '52주 최고 대비', value: (row) => gap(row, row.quote?.high52), cell: (_, value) => percent(value) }
const LOW: Column = { key: 'low', label: '52주 최저 대비', value: (row) => gap(row, row.quote?.low52), cell: (_, value) => percent(value) }
const QUANTITY: Column = { key: 'quantity', label: '수량', value: ({ holding }) => holding?.quantity, cell: (_, value) => `${formatNumber(value)}주` }
const GAIN: Column = {
  key: 'gain',
  label: '평가 손익',
  value: ({ holding }) => holding?.evaluationPnlKrw,
  cell: (_, value) => <span className={changeClass(value)}>{formatSigned(value)}원</span>,
}

/** 값이 없는 종목은 늘 맨 뒤다 */
export function sortRows(rows: StockRow[], column: Pick<Column, 'value'>, descending: boolean): StockRow[] {
  return [...rows].sort((a, b) => {
    const x = column.value(a)
    const y = column.value(b)
    if (x === undefined || y === undefined) return Number(x === undefined) - Number(y === undefined)
    return descending ? y - x : x - y
  })
}

type Props = { rows: StockRow[]; held: boolean; empty: string; watched: string[]; onOpen: (symbol: string) => void; onToggle: (symbol: string) => void }

/** 홈의 내 종목 표. 제목을 누르면 큰 값부터, 다시 누르면 작은 값부터, 한 번 더 누르면 넣은 차례 */
export function StockTable({ rows, held, empty, watched, onOpen, onToggle }: Props) {
  const [sort, setSort] = useState<{ key: string; descending: boolean } | null>(null)
  if (!rows.length) return <p className="stock-table-empty sub">{empty}</p>
  const columns = held ? [PRICE, RATE, QUANTITY, GAIN, VOLUME, CAP, HIGH] : [PRICE, RATE, VOLUME, CAP, HIGH, LOW]
  const sorted = columns.find((column) => column.key === sort?.key)
  const next = (key: string) => (sort?.key !== key ? { key, descending: true } : sort.descending ? { key, descending: false } : null)

  return (
    <div className="stock-table-scroll">
      <table className="stock-table">
        <thead>
          <tr>
            <th scope="col">종목</th>
            {columns.map(({ key, label }) => (
              <th key={key} scope="col" data-column={key} aria-sort={sort?.key === key ? (sort.descending ? 'descending' : 'ascending') : undefined}>
                <button type="button" onClick={() => setSort(next(key))}>
                  {label}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(sorted ? sortRows(rows, sorted, sort!.descending) : rows).map((row) => (
            <tr key={row.symbol}>
              <th scope="row">
                <StarButton name={row.name} on={watched.includes(row.symbol)} onClick={() => onToggle(row.symbol)} />
                <button type="button" className="stock-table-name" onClick={() => onOpen(row.symbol)}>
                  {row.name}
                  {row.quote?.flags?.map((flag) => (
                    <em key={flag}>{flag}</em>
                  ))}
                  <small className="sub">{row.sector}</small>
                </button>
              </th>
              {columns.map((column) => {
                const value = column.value(row)
                return (
                  <td key={column.key} data-column={column.key}>
                    {value === undefined ? '–' : column.cell(row, value)}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

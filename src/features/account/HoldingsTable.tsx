import { useState } from 'react'
import { changeClass, formatNumber, formatSigned } from '../../shared/format'
import { sortHoldings, type SortKey } from './rules'
import type { Holding } from './types'

type Props = {
  holdings: Holding[]
  /** 주식현황에서 열 수 있는 종목만 이름이 단추가 된다 */
  canOpen: (symbol: string) => boolean
  onOpen: (symbol: string) => void
}

const COLUMNS: { label: string; sort?: SortKey }[] = [
  { label: '종목' },
  { label: '수량' },
  { label: '평균가' },
  { label: '현재가' },
  { label: '오늘', sort: 'dayChangePct' },
  { label: '평가 손익', sort: 'evaluationPnlKrw' },
  { label: '수익률', sort: 'returnPct' },
  { label: '비중', sort: 'weightPct' },
]

export function HoldingsTable({ holdings, canOpen, onOpen }: Props) {
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: 'weightPct', descending: true })
  const gains = holdings.filter((h) => h.evaluationPnlKrw > 0).length
  const losses = holdings.filter((h) => h.evaluationPnlKrw < 0).length

  return (
    <section className="account-panel" data-block="acHold" aria-labelledby="holdings-title">
      <header>
        <h2 id="holdings-title">보유 종목</h2>
        {holdings.length > 0 && (
          <span className="sub">
            {holdings.length}종목, 이익 {gains}, 손실 {losses}
          </span>
        )}
      </header>
      {holdings.length === 0 ? (
        <p className="account-empty sub">가진 종목이 없어요.</p>
      ) : (
        <div className="account-scroll">
          <table>
            <thead>
              <tr>
                {COLUMNS.map(({ label, sort: key }) => {
                  if (!key) return <th key={label}>{label}</th>
                  const on = sort.key === key
                  return (
                    <th key={label} aria-sort={on ? (sort.descending ? 'descending' : 'ascending') : 'none'}>
                      <button type="button" onClick={() => setSort({ key, descending: on ? !sort.descending : true })}>
                        {label}
                        <span aria-hidden="true">{on && !sort.descending ? '▲' : '▼'}</span>
                      </button>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {sortHoldings(holdings, sort.key, sort.descending).map((h) => (
                <tr key={h.symbol}>
                  <th scope="row">
                    {canOpen(h.symbol) ? (
                      <button type="button" className="account-link" onClick={() => onOpen(h.symbol)}>
                        {h.name}
                      </button>
                    ) : (
                      h.name
                    )}
                  </th>
                  <td>{formatNumber(h.quantity)}</td>
                  <td>{formatNumber(h.averagePriceKrw)}</td>
                  <td>{formatNumber(h.currentPriceKrw)}</td>
                  <td className={changeClass(h.dayChangePct)}>{formatSigned(h.dayChangePct, 2)}%</td>
                  <td className={changeClass(h.evaluationPnlKrw)}>{formatSigned(h.evaluationPnlKrw)}원</td>
                  <td className={changeClass(h.returnPct)}>{formatSigned(h.returnPct, 2)}%</td>
                  <td>
                    <span className="weight" aria-hidden="true">
                      <span style={{ width: `${Math.min(100, Math.max(0, h.weightPct ?? 0))}%` }} />
                    </span>
                    <span className="weight-text">{h.weightPct === null ? '–' : `${Math.round(h.weightPct)}%`}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

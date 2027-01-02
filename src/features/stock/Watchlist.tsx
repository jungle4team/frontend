import { useId } from 'react'
import { changeClass, formatNumber, formatRate } from '../../shared/format'
import type { StockPrice } from './types'
import './Watchlist.css'

type Props = {
  /** unknown은 아직 값을 모르는 종목 */
  items: (StockPrice & { unknown?: boolean })[]
  selected: string
  onSelect: (symbol: string) => void
  /** 값이 어디서 온 것인지 알릴 때 */
  note?: string
}

export function Watchlist({ items, selected, onSelect, note }: Props) {
  const title = useId()
  return (
    <section className="watchlist" data-block="watch" aria-labelledby={title}>
      <h2 id={title}>
        관심 종목 {note && <span className="mock-tag">{note}</span>}
      </h2>
      {items.length === 0 ? (
        <p className="sub">관심 종목이 없어요.</p>
      ) : (
        <ul>
          {items.map((item) => (
            <li key={item.symbol}>
              <button type="button" aria-current={item.symbol === selected} onClick={() => onSelect(item.symbol)}>
                <span className="name">{item.name}</span>
                <span className="price">{item.unknown ? '–' : formatNumber(item.price)}</span>
                <span className="code sub">{item.symbol}</span>
                <span className={`rate ${item.unknown ? '' : changeClass(item.price - item.prevClose)}`}>{item.unknown ? '' : formatRate(item.price, item.prevClose)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

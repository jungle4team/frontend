import { useId } from 'react'
import { changeClass, formatNumber, formatRate } from '../../shared/format'
import type { Quote } from './quotes'
import './Watchlist.css'

type Props = {
  /** quote가 없으면 아직 값을 모르는 종목 */
  items: { symbol: string; name: string; quote?: Pick<Quote, 'price' | 'prevClose'> }[]
  selected: string
  onSelect: (symbol: string) => void
  empty: string
}

export function Watchlist({ items, selected, onSelect, empty }: Props) {
  const title = useId()
  return (
    <section className="watchlist" data-block="watch" aria-labelledby={title}>
      <h2 id={title}>관심 종목</h2>
      {items.length === 0 ? (
        <p className="sub">{empty}</p>
      ) : (
        <ul>
          {items.map(({ symbol, name, quote }) => (
            <li key={symbol}>
              <button type="button" aria-current={symbol === selected} onClick={() => onSelect(symbol)}>
                <span className="name">{name}</span>
                <span className="price">{quote ? formatNumber(quote.price) : '–'}</span>
                <span className="code sub">{symbol}</span>
                <span className={`rate ${quote ? changeClass(quote.price - quote.prevClose) : ''}`}>{quote ? formatRate(quote.price, quote.prevClose) : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

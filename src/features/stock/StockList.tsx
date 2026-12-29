import type { ReactNode } from 'react'
import { changeClass, formatNumber, formatRate } from '../../shared/format'
import { StarButton } from './StarButton'
import './StockList.css'

export type StockLine = {
  symbol: string
  name: string
  /** 값을 모르면 null */
  price: number | null
  prevClose: number
  /** 이름 아래 작은 글. 업종 */
  note: ReactNode
}

type Props = {
  items: StockLine[]
  empty: string
  watched: string[]
  onOpen: (symbol: string) => void
  onToggle: (symbol: string) => void
}

/** 홈의 최근 본 종목 */
export function StockList({ items, empty, watched, onOpen, onToggle }: Props) {
  if (items.length === 0) return <p className="sub stock-list-empty">{empty}</p>
  return (
    <ul className="stock-list">
      {items.map((item) => {
        const cells = (
          <>
            <span className="name">
              {item.name}
              <small className="sub">{item.note}</small>
            </span>
            <span className="price">
              {item.price === null ? '–' : formatNumber(item.price)}
              {item.price !== null && <small className={changeClass(item.price - item.prevClose)}>{formatRate(item.price, item.prevClose)}</small>}
            </span>
          </>
        )
        return (
          <li key={item.symbol}>
            <button type="button" className="row" onClick={() => onOpen(item.symbol)}>
              {cells}
            </button>
            <StarButton name={item.name} on={watched.includes(item.symbol)} onClick={() => onToggle(item.symbol)} />
          </li>
        )
      })}
    </ul>
  )
}

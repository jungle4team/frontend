import type { ReactNode } from 'react'
import { changeClass, formatNumber, formatRate } from '../../shared/format'
import { Spark } from '../../shared/ui/Spark'
import { StarButton } from './StarButton'
import './StockList.css'

export type StockLine = {
  symbol: string
  name: string
  price: number
  prevClose: number
  closes: number[]
  /** 이름 아래 작은 글. 업종이나 보유 수량 */
  note: ReactNode
}

type Props = {
  items: StockLine[]
  empty: string
  watched: string[]
  onOpen: (symbol: string) => void
  onToggle: (symbol: string) => void
}

/** 홈의 내 종목과 최근 본 종목 */
export function StockList({ items, empty, watched, onOpen, onToggle }: Props) {
  if (items.length === 0) return <p className="sub stock-list-empty">{empty}</p>
  return (
    <ul className="stock-list">
      {items.map((item) => (
        <li key={item.symbol}>
          <button type="button" className="row" onClick={() => onOpen(item.symbol)}>
            <span className="name">
              {item.name}
              <small className="sub">{item.note}</small>
            </span>
            <Spark values={item.closes} />
            <span className="price">
              {formatNumber(item.price)}
              <small className={changeClass(item.price - item.prevClose)}>{formatRate(item.price, item.prevClose)}</small>
            </span>
          </button>
          <StarButton name={item.name} on={watched.includes(item.symbol)} onClick={() => onToggle(item.symbol)} />
        </li>
      ))}
    </ul>
  )
}

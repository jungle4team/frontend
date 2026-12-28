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
  /** 상세 창과 관심 목록이 아직 모르는 종목. 누를 수 없다 */
  outside?: boolean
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
      {items.map((item) => {
        const cells = (
          <>
            <span className="name">
              {item.name}
              <small className="sub">{item.note}</small>
            </span>
            {item.closes.length > 1 ? <Spark values={item.closes} /> : <span />}
            <span className="price">
              {formatNumber(item.price)}
              <small className={changeClass(item.price - item.prevClose)}>{formatRate(item.price, item.prevClose)}</small>
            </span>
          </>
        )
        return (
          <li key={item.symbol}>
            {item.outside ? (
              <div className="row">{cells}</div>
            ) : (
              <button type="button" className="row" onClick={() => onOpen(item.symbol)}>
                {cells}
              </button>
            )}
            {item.outside ? (
              <span className="star" aria-hidden="true" />
            ) : (
              <StarButton name={item.name} on={watched.includes(item.symbol)} onClick={() => onToggle(item.symbol)} />
            )}
          </li>
        )
      })}
    </ul>
  )
}

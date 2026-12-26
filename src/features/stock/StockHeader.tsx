import { changeClass, formatChange, formatNumber } from '../../shared/format'
import type { StockPrice } from './types'
import './StockHeader.css'

export function StockHeader({ name, symbol, price, prevClose }: StockPrice) {
  return (
    <header className="stock-header">
      <h1>{name}</h1>
      <span className="sub">{symbol}</span>
      <strong>
        {formatNumber(price)}
        <small>원</small>
      </strong>
      <span className={changeClass(price - prevClose)}>{formatChange(price, prevClose)}</span>
      <span className="mock-tag">예시 데이터</span>
    </header>
  )
}

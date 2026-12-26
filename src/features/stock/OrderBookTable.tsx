import type { CSSProperties } from 'react'
import { changeClass, formatNumber } from '../../shared/format'
import type { Level, OrderBook } from './types'
import './OrderBookTable.css'

type Props = {
  book: OrderBook
  price: number
  prevClose: number
}

/** 위는 파는 값, 아래는 사는 값. 막대는 잔량이다 */
export function OrderBookTable({ book, price, prevClose }: Props) {
  const max = Math.max(1, ...[...book.asks, ...book.bids].map((level) => level.quantity))
  const bar = (level: Level) => (
    <span style={{ '--w': `${(level.quantity / max) * 100}%` } as CSSProperties}>{formatNumber(level.quantity)}</span>
  )
  const row = (level: Level, side: 'ask' | 'bid') => (
    <tr key={`${side}-${level.price}`} aria-current={level.price === price ? 'true' : undefined}>
      <td className="ask">{side === 'ask' && bar(level)}</td>
      <th scope="row" className={changeClass(level.price - prevClose)}>
        {formatNumber(level.price)}
      </th>
      <td className="bid">{side === 'bid' && bar(level)}</td>
    </tr>
  )

  return (
    <section className="orderbook" aria-labelledby="orderbook-title">
      <h2 id="orderbook-title">호가</h2>
      <table aria-labelledby="orderbook-title">
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">매도 잔량</span>
            </th>
            <th scope="col">
              <span className="sr-only">가격</span>
            </th>
            <th scope="col">
              <span className="sr-only">매수 잔량</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {[...book.asks].reverse().map((level) => row(level, 'ask'))}
          {book.bids.map((level) => row(level, 'bid'))}
        </tbody>
        <tfoot>
          <tr>
            <td className="ask">
              <span>{formatNumber(book.totalAskQuantity)}</span>
            </td>
            <th scope="row">합계</th>
            <td className="bid">
              <span>{formatNumber(book.totalBidQuantity)}</span>
            </td>
          </tr>
        </tfoot>
      </table>
    </section>
  )
}

import { useId, type CSSProperties } from 'react'
import { changeClass, formatNumber } from '../../shared/format'
import type { Level, OrderBook } from './types'
import './OrderBookTable.css'

type Ratio = { askPercent: number; bidPercent: number } | null

type Props = {
  /** 보여 줄 호가가 없으면 null */
  book: Pick<OrderBook, 'asks' | 'bids' | 'totalAskQuantity' | 'totalBidQuantity'> | null
  price: number | null
  prevClose: number | null
  /** 실시간일 때만 준다. 값이 없으면 null */
  ratio?: Ratio
  /** 호가가 없을 때 적는 말 */
  empty?: string
  /** 어느 종목의 호가인지 적을 때 */
  name?: string
}

/** 총잔량에서 매수와 매도가 차지하는 비율. 비율이 없으면 자리만 둔다 */
export function BookRatio({ ratio }: { ratio: Ratio }) {
  if (!ratio) return <p className="book-ratio" data-empty aria-hidden="true">&nbsp;</p>
  return (
    <p className="book-ratio" style={{ '--bid': `${ratio.bidPercent}%` } as CSSProperties}>
      <span className="up">매수 {ratio.bidPercent.toFixed(1)}%</span>
      <span className="dn">매도 {ratio.askPercent.toFixed(1)}%</span>
    </p>
  )
}

// 호가가 없을 때도 표의 높이를 지켜 화면이 들썩이지 않게 한다
const BLANK: null[] = Array(10).fill(null)

/** 위는 파는 값, 아래는 사는 값. 막대는 잔량이다. ratio를 주지 않으면 비율 줄이 없다 */
export function OrderBookTable({ book, price, prevClose, ratio, empty = '기다리는 중이에요', name }: Props) {
  // 내 탭과 상세 창이 함께 떠 있을 수 있어 번호를 새로 받는다
  const title = useId()
  const asks: (Level | null)[] = book?.asks ?? BLANK
  const bids: (Level | null)[] = book?.bids ?? BLANK
  const max = Math.max(1, ...[...(book?.asks ?? []), ...(book?.bids ?? [])].map((level) => level.quantity))
  const bar = (level: Level) => (
    <span style={{ '--w': `${(level.quantity / max) * 100}%` } as CSSProperties}>{formatNumber(level.quantity)}</span>
  )
  const row = (level: Level | null, side: 'ask' | 'bid', i: number) => (
    <tr key={`${side}-${i}`} aria-current={level && level.price === price ? 'true' : undefined}>
      <td className="ask">{level && side === 'ask' && bar(level)}</td>
      <th scope="row" className={!level || prevClose === null ? '' : changeClass(level.price - prevClose)}>
        {level ? formatNumber(level.price) : '\u00a0'}
      </th>
      <td className="bid">{level && side === 'bid' && bar(level)}</td>
    </tr>
  )

  return (
    <section className="orderbook" data-block="book" aria-labelledby={title}>
      <h2>
        <span id={title}>호가</span>
        {name && <small className="sub">{name}</small>}
        {!book && <small className="sub">{empty}</small>}
      </h2>
      <table aria-labelledby={title}>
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
          {asks.map((level, i) => row(level, 'ask', i)).reverse()}
          {bids.map((level, i) => row(level, 'bid', i))}
        </tbody>
        <tfoot>
          <tr>
            <td className="ask">
              <span>{book ? formatNumber(book.totalAskQuantity) : '–'}</span>
            </td>
            <th scope="row">합계</th>
            <td className="bid">
              <span>{book ? formatNumber(book.totalBidQuantity) : '–'}</span>
            </td>
          </tr>
        </tfoot>
      </table>
      {ratio !== undefined && <BookRatio ratio={ratio} />}
    </section>
  )
}

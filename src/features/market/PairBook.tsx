import type { CSSProperties } from 'react'
import { formatNumber } from '../../shared/format'
import { BookRatio } from '../stock/OrderBookTable'
import type { Level } from '../stock/types'
import type { Book } from './types'
import './market.css'

// 호가가 없을 때도 높이를 지켜 위의 차트가 들썩이지 않게 한다
const BLANK = Array.from({ length: 10 }, (_, i) => i)

/** 두 종목 보기의 낮은 호가. 왼쪽이 사는 값, 오른쪽이 파는 값이고 위가 가장 좋은 값이다 */
export function PairBook({ book, name }: { book: Book | null; name: string }) {
  const max = Math.max(1, ...[...(book?.asks ?? []), ...(book?.bids ?? [])].map((level) => level.quantity))
  const width = (level?: Level) => ({ '--w': `${((level?.quantity ?? 0) / max) * 100}%` }) as CSSProperties
  const text = (value?: number) => (value === undefined ? '\u00a0' : formatNumber(value))

  return (
    <div className="pair-book">
      <table aria-label={book ? `${name} 호가` : `${name} 호가, 기다리는 중`}>
        <thead>
          <tr>
            <th scope="col">매수 잔량</th>
            <th scope="col">매수</th>
            <th scope="col">매도</th>
            <th scope="col">매도 잔량</th>
          </tr>
        </thead>
        <tbody>
          {BLANK.map((i) => (
            <tr key={i}>
              <td className="bid" style={width(book?.bids[i])}>
                {text(book?.bids[i].quantity)}
              </td>
              <td className="up">{text(book?.bids[i].price)}</td>
              <td className="dn">{text(book?.asks[i].price)}</td>
              <td className="ask" style={width(book?.asks[i])}>
                {text(book?.asks[i].quantity)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>{book ? formatNumber(book.totalBidQuantity) : '–'}</td>
            <th scope="row" colSpan={2}>
              {book ? '총잔량' : '호가를 기다리는 중이에요'}
            </th>
            <td>{book ? formatNumber(book.totalAskQuantity) : '–'}</td>
          </tr>
        </tfoot>
      </table>
      <BookRatio ratio={book?.quantityRatio ?? null} />
    </div>
  )
}

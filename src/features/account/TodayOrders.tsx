import { Fragment, useState } from 'react'
import { formatNumber } from '../../shared/format'
import { SettlementRow } from '../order/SettlementRow'
import { ORDER_FILTERS, quantityText, STATUS_LABEL, timeText, type OrderFilter } from './rules'
import type { TodayOrder } from './types'

/** 오늘 주문 내역. 보기만 한다. 주문을 고치거나 취소하지 않는다. accountId가 있으면 이 서비스로 낸 주문의 정산을 펼쳐 볼 수 있다 */
export function TodayOrders({ orders, accountId }: { orders: TodayOrder[]; accountId?: number }) {
  const [filter, setFilter] = useState<OrderFilter>('all')
  const [open, setOpen] = useState<string | null>(null)
  const shown = orders
    .filter(ORDER_FILTERS.find((item) => item.value === filter)!.match)
    .sort((a, b) => b.orderedAt.localeCompare(a.orderedAt))

  return (
    <section className="account-panel" aria-labelledby="orders-title">
      <header>
        <h2 id="orders-title">오늘 주문</h2>
        <div className="account-filters" role="group" aria-label="주문 상태">
          {ORDER_FILTERS.map(({ value, label, match }) => (
            <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {label} {orders.filter(match).length}
            </button>
          ))}
        </div>
      </header>
      {shown.length === 0 ? (
        <p className="account-empty sub">{filter === 'all' ? '오늘 낸 주문이 없어요.' : '해당하는 주문이 없어요.'}</p>
      ) : (
        <div className="account-scroll">
          <table className="account-orders">
            <thead>
              <tr>
                <th>시각</th>
                <th>종목</th>
                <th>수량, 가격</th>
                <th>상태</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((order) => {
                const settles = accountId !== undefined && !!order.orderId && order.filledQuantity > 0
                return (
                  <Fragment key={order.orderNo}>
                    <tr>
                      <td className="sub">{timeText(order.orderedAt)}</td>
                      <th scope="row">
                        <b className={order.side === 'BUY' ? 'up' : 'dn'}>{order.side === 'BUY' ? '매수' : '매도'}</b>{' '}
                        {order.name ?? order.symbol}
                        {order.venue !== undefined && <small className="sub"> {order.venue ?? '거래소 미확인'}</small>}
                        {order.orderRole === 'AMEND_OR_CANCEL' && <small className="sub"> 정정·취소</small>}
                      </th>
                      <td>
                        {quantityText(order)}, {order.orderPriceKrw === 0 ? '시장가' : formatNumber(order.orderPriceKrw)}
                      </td>
                      <td className={order.status === 'REJECTED' || order.status === 'UNKNOWN' ? 'warn' : ''}>
                        {STATUS_LABEL[order.status]}
                        {settles && (
                          <button type="button" className="account-settle" aria-expanded={open === order.orderId} onClick={() => setOpen(open === order.orderId ? null : order.orderId!)}>
                            정산
                          </button>
                        )}
                      </td>
                    </tr>
                    {settles && open === order.orderId && <SettlementRow accountId={accountId} orderId={order.orderId!} columns={4} />}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

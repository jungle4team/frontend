import { useState } from 'react'
import { formatNumber } from '../../shared/format'
import { refreshLive } from './refresh'
import { startCancelReview } from './review'
import { SIDE_LABEL } from './rules'
import { venueOf } from './types'
import { canCancel, isWorking, removeOrder, statusText, useOrders, type Tracked } from './tracked'

export function TrackedOrders() {
  const orders = useOrders()
  if (orders.length === 0) return null
  return (
    <div className="tracked">
      <h3>이번에 낸 주문</h3>
      <ul>
        {orders.map((order) => (
          <TrackedOrder key={order.view.id} order={order} />
        ))}
      </ul>
    </div>
  )
}

function TrackedOrder({ order }: { order: Tracked }) {
  const { name, view, check } = order
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const working = isWorking(order)
  const closable = check === 'missing' || check === 'manual' || check === 'notSent' || (check === 'ok' && !working)
  const cancelRequest = view.live.terms.kind === 'CANCEL'

  async function lookup() {
    setBusy(true)
    setMessage('')
    if (!(await refreshLive(view.id))) setMessage('지금은 확인할 수 없어요.')
    setBusy(false)
  }

  // 취소도 확인 창에서 눌러야 나간다
  async function cancel() {
    setBusy(true)
    setMessage('')
    const result = await startCancelReview(order)
    if (!result.ok) setMessage(result.message)
    setBusy(false)
  }

  return (
    <li>
      <p>
        <strong>
          {name} {formatNumber(view.terms.quantity)}주 {SIDE_LABEL[view.terms.side]}
          {cancelRequest && ' 취소'}
        </strong>{' '}
        <span className="sub">
          {formatNumber(view.terms.limitPrice)}원 {venueOf(view.live)}
        </span>
      </p>
      <p role="status">{message || statusText(order)}</p>
      <div className="tracked-actions">
        {(check === 'unknown' || check === 'manual' || working) && (
          <button type="button" disabled={busy} onClick={lookup}>
            상태 확인
          </button>
        )}
        {canCancel(order) && (
          <button type="button" disabled={busy} onClick={cancel}>
            주문 취소
          </button>
        )}
        {closable && (
          <button type="button" onClick={() => removeOrder(view.id)}>
            닫기
          </button>
        )}
      </div>
    </li>
  )
}

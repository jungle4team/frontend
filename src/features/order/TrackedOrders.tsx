import { useState } from 'react'
import { formatNumber } from '../../shared/format'
import { cancelOrder, errorMessage, findOrder } from './api'
import { findLive } from './live'
import { startCancelReview } from './review'
import { SIDE_LABEL } from './rules'
import { canCancel, checkOf, isWorking, markCanceling, removeOrder, saveOrder, statusText, useOrders, type Tracked } from './tracked'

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
  const cancelRequest = view.live?.terms.kind === 'CANCEL'

  async function lookup() {
    setBusy(true)
    setMessage('')
    try {
      if (view.live) {
        const found = await findLive(view)
        if (!found) setMessage('지금은 확인할 수 없어요.')
        else {
          // 취소를 보낸 주문은 끝난 상태가 올 때까지 '취소 확인 중'으로 둔다
          const next = { ...found.view, cancelPending: view.cancelPending && (found.view.state === 'OPEN' || found.view.state === 'PARTIALLY_FILLED') }
          const nextCheck = found.manual ? 'manual' : checkOf(next, Date.now())
          saveOrder({ name, view: next, check: nextCheck })
          // 취소가 거절됐거나 접수되지 않았으면 원래 주문을 다시 취소할 수 있게 한다
          if (cancelRequest && (next.state === 'REJECTED' || nextCheck === 'notSent')) markCanceling(next, false)
        }
        setBusy(false)
        return
      }
      const result = await findOrder(view.id)
      if (result.ok && result.data) saveOrder({ name, view: result.data, check: checkOf(result.data, Date.now()) })
      else if (!result.ok && result.error.code === 'ORDER_NOT_FOUND') saveOrder({ ...order, check: 'missing' })
      else setMessage('지금은 확인할 수 없어요.')
    } catch {
      setMessage('지금은 확인할 수 없어요.')
    }
    setBusy(false)
  }

  async function cancel() {
    setBusy(true)
    setMessage('')
    // 실전 주문의 취소도 확인 창에서 눌러야 나간다
    if (view.live) {
      const result = await startCancelReview(order)
      if (!result.ok) setMessage(result.message)
      setBusy(false)
      return
    }
    try {
      const result = await cancelOrder(view.id)
      if (result.ok && result.data) saveOrder({ name, view: result.data, check: checkOf(result.data, Date.now()) })
      else if (!result.ok && result.error.status === 409) setMessage('취소할 수 없는 상태예요. 상태를 확인해 주세요.')
      else setMessage(result.ok ? '취소됐는지 확인해 주세요.' : errorMessage(result.error))
    } catch {
      setMessage('취소됐는지 확인해 주세요.')
    }
    setBusy(false)
  }

  return (
    <li>
      <p>
        <strong>
          {name} {formatNumber(view.terms.quantity)}주 {SIDE_LABEL[view.terms.side]}
          {cancelRequest && ' 취소'}
        </strong>{' '}
        <span className="sub">{formatNumber(view.terms.limitPrice)}원</span>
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

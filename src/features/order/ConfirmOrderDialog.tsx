import { useEffect, useRef } from 'react'
import { formatNumber } from '../../shared/format'
import { SIDE_LABEL } from './rules'
import { venueOf, type OrderView } from './types'
import './OrderPanel.css'

type Props = {
  name: string
  draft: OrderView
  busy: boolean
  /** 지금은 보낼 수 없는 까닭. 있으면 주문 단추를 막는다 */
  block?: string
  onCancel: () => void
  onConfirm: () => void
}

/** 보내기 전에 서버가 만든 초안을 그대로 보여 준다. 처음 초점은 취소에 있어 Enter를 두 번 눌러도 나가지 않는다 */
export function ConfirmOrderDialog({ name, draft, busy, block = '', onCancel, onConfirm }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const before = useRef<HTMLElement | null>(null)
  // 닫히면 열기 전에 있던 곳(AI가 열었으면 대화창)으로 초점을 돌려준다
  useEffect(() => {
    if (!dialog.current!.open) {
      before.current = document.activeElement as HTMLElement | null
      dialog.current!.showModal()
    }
    return () => before.current?.focus()
  }, [])

  const { side, limitPrice, quantity } = draft.terms
  const { live } = draft
  const cancel = live.terms.kind === 'CANCEL'
  const weight = live.projectedWeightPercent
  const until = new Date(draft.expiresAt).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })

  return (
    <dialog
      ref={dialog}
      className="confirm-order"
      data-agent="off-limits"
      aria-labelledby="confirm-order-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onCancel()
      }}
      onClose={() => {
        if (!busy) onCancel()
      }}
    >
      <h2 id="confirm-order-title">
        {name} {formatNumber(quantity)}주 {SIDE_LABEL[side]}
        {cancel && ' 주문 취소'}
      </h2>
      <dl className="order-summary">
        <div>
          <dt>주문 종류</dt>
          <dd>{cancel ? '취소 (실전 주문)' : '지정가 (실전 주문)'}</dd>
        </div>
        <div>
          <dt>거래소</dt>
          <dd>{venueOf(live) === 'NXT' ? 'NXT 애프터마켓' : 'KRX'}</dd>
        </div>
        <div>
          <dt>가격</dt>
          <dd>{formatNumber(limitPrice)}원</dd>
        </div>
        <div>
          <dt>{cancel ? '주문 금액' : '예상 금액'}</dt>
          <dd>{cancel ? `${formatNumber(limitPrice * quantity)}원` : live.expectedAmount == null ? '미확인' : `${formatNumber(live.expectedAmount)}원`}</dd>
        </div>
        {weight != null && (
          <div>
            <dt>체결 뒤 종목 비중</dt>
            <dd>{weight}%</dd>
          </div>
        )}
      </dl>
      <p className="confirm-live">{cancel ? '실제 계좌의 주문을 취소해요.' : '실제 계좌로 주문이 나가요.'}</p>
      <p className="sub">{until}까지 확인할 수 있어요.</p>
      <p className="confirm-block" role="status">
        {!busy && block}
      </p>
      <div className="confirm-actions">
        <button type="button" disabled={busy} onClick={onCancel}>
          {cancel ? '닫기' : '취소'}
        </button>
        <button type="button" className={`order-button ${side === 'BUY' ? 'buy' : 'sell'}`} disabled={busy || !!block} onClick={onConfirm}>
          {busy ? '보내는 중' : cancel ? '취소 요청 보내기' : `${SIDE_LABEL[side]} 주문`}
        </button>
      </div>
    </dialog>
  )
}

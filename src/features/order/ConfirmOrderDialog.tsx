import { useEffect, useRef } from 'react'
import { formatNumber } from '../../shared/format'
import { SIDE_LABEL } from './rules'
import { venueOf, type OrderView } from './types'
import './OrderPanel.css'

type Props = {
  name: string
  draft: OrderView
  /** AI에게 말하거나 적은 문장. AI가 매수와 매도를 바꿔 읽어도 알아볼 수 있게 조건 위에 그대로 보인다 */
  said?: string
  busy: boolean
  /** 지금은 보낼 수 없는 까닭. 있으면 주문 단추를 막는다 */
  block?: string
  onCancel: () => void
  /** 주문 칸에서 고치기. AI가 연 확인에만 있다 */
  onEdit?: () => void
  onConfirm: () => void
}

/** 보내기 전에 서버가 만든 초안을 그대로 보여 준다. 처음 초점은 취소에 있어 Enter를 두 번 눌러도 나가지 않는다 */
export function ConfirmOrderDialog({ name, draft, said, busy, block = '', onCancel, onEdit, onConfirm }: Props) {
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

  const { symbol, side, limitPrice, quantity } = draft.terms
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
      {said !== undefined && (
        <figure className="order-said">
          <figcaption>내가 말한 내용</figcaption>
          <blockquote>{said}</blockquote>
        </figure>
      )}
      <dl className="order-summary">
        <div>
          <dt>계좌</dt>
          {/* 서버가 계좌번호를 주지 않는다. 연결한 계좌가 여러 개면 주문이 막히므로 하나뿐이다 */}
          <dd>한국투자증권 실전계좌</dd>
        </div>
        <div>
          <dt>종목</dt>
          <dd>
            {name} ({symbol})
          </dd>
        </div>
        <div>
          <dt>주문</dt>
          <dd>
            지정가 <strong className={side === 'BUY' ? 'up' : 'dn'}>{SIDE_LABEL[side]}</strong>
            {cancel && ' 취소'}
          </dd>
        </div>
        <div>
          <dt>거래소</dt>
          <dd>{venueOf(live) === 'NXT' ? 'NXT 애프터마켓' : 'KRX'}</dd>
        </div>
        <div>
          <dt>수량</dt>
          <dd>{formatNumber(quantity)}주</dd>
        </div>
        <div>
          <dt>1주 가격</dt>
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
        {said !== undefined && (
          <button type="button" disabled={busy} onClick={onEdit}>
            수정
          </button>
        )}
        <button type="button" className={`order-button ${side === 'BUY' ? 'buy' : 'sell'}`} disabled={busy || !!block} onClick={onConfirm}>
          {busy ? '보내는 중' : cancel ? '취소 요청 보내기' : `실전 ${SIDE_LABEL[side]} 제출`}
        </button>
      </div>
    </dialog>
  )
}

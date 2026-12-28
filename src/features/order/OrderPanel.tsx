import { useEffect, useRef, useState, type FormEvent } from 'react'
import { formatNumber } from '../../shared/format'
import { classifySubmit, createDraft, errorMessage, submitOrder } from './api'
import { ConfirmOrderDialog } from './ConfirmOrderDialog'
import { orderCapacity } from './mock'
import { maxQuantity, orderProblem, parseAmount, SIDE_LABEL, stepPrice } from './rules'
import { checkOf, isBlocking, removeOrder, saveOrder, useOrders } from './tracked'
import { TrackedOrders } from './TrackedOrders'
import type { OrderFill, OrderView, Side } from './types'
import './OrderPanel.css'

type Props = {
  symbol: string
  name: string
  /** 지정가 칸에 처음 채우는 참고가. 시세가 늦거나 끊기면 null */
  price: number | null
  bestAsk: number | null
  bestBid: number | null
  /** 실시간 시세가 늦거나 끊겨서 참고가를 쓸 수 없다 */
  stale?: boolean
  /** 주문 초안의 '주문 칸에 담기'나 대화창이 채운 처음 값 */
  initial?: Pick<OrderFill, 'side' | 'quantity' | 'price' | 'by'>
}

const PERCENTS = [10, 25, 50, 100]

/**
 * 지정가 주문서. 사용자가 확인 창에서 눌러야만 보낸다.
 * 밖(대화창, 음성)에서는 처음 값을 채울 수만 있고 보내는 길은 두지 않는다.
 * initial은 새로 만들 때의 처음 값일 뿐이다. 종목이 바뀌거나 다시 채우면 key로 새로 만든다
 */
export function OrderPanel({ symbol, name, price, bestAsk, bestBid, stale = false, initial }: Props) {
  const [side, setSide] = useState<Side>(initial?.side ?? 'BUY')
  // 사람이 넣은 값이 먼저다. 대화창에 말한 가격도 사람이 넣은 값이다.
  // 그전에는 처음 받은 참고가를 그대로 두어 시세를 따라 움직이지 않게 하고, 시세가 늦어지면 비운다
  const [typed, setTyped] = useState<number | null>(initial?.price ?? null)
  const [adopted, setAdopted] = useState(price)
  if (price === null ? adopted !== null : adopted === null) setAdopted(price)
  const limit = typed ?? adopted ?? 0
  const [quantity, setQuantity] = useState(initial?.quantity ?? 1)
  const [filled, setFilled] = useState(initial !== undefined)
  const [draft, setDraft] = useState<OrderView | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const orders = useOrders()
  // 화면이 다시 그려지기 전의 두 번째 클릭도 막는다
  const inFlight = useRef(false)
  const orderButton = useRef<HTMLButtonElement>(null)
  const hadDialog = useRef(false)

  // 확인 창이 닫히면 초점을 주문 단추로 돌린다
  useEffect(() => {
    if (hadDialog.current && !draft) orderButton.current?.focus()
    hadDialog.current = draft !== null
  }, [draft])

  const capacity = orderCapacity(symbol)
  const max = maxQuantity(side, limit, capacity)
  const problem = orderProblem(side, limit, quantity, capacity)
  const blocked = orders.some(isBlocking)

  const edit = (next: { side?: Side; limit?: number; quantity?: number }) => {
    if (next.side !== undefined) setSide(next.side)
    if (next.limit !== undefined) setTyped(next.limit)
    if (next.quantity !== undefined) setQuantity(next.quantity)
    setMessage('')
    setFilled(false)
  }

  // 1단계: 서버에 초안을 만들고 확인 창을 띄운다. 아직 주문은 나가지 않는다
  async function review(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current || blocked || problem) return
    inFlight.current = true
    setBusy(true)
    setMessage('')
    try {
      const result = await createDraft({ clientOrderId: crypto.randomUUID(), symbol, side, limitPrice: limit, quantity })
      if (result.ok && result.data) setDraft(result.data)
      else setMessage(result.ok ? '주문 서버의 응답을 확인할 수 없어요.' : errorMessage(result.error))
    } catch {
      setMessage('주문 서버에 연결할 수 없어요.')
    }
    inFlight.current = false
    setBusy(false)
  }

  // 2단계: 한 번만 보낸다. 응답을 못 받으면 다시 보내지 않고 모르는 주문으로 남긴다
  async function send(order: OrderView) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    saveOrder({ name, view: order, check: 'sending' })
    const outcome = await submitOrder(order.id, order.terms).then(classifySubmit, () => ({ kind: 'unknown' }) as const)
    if (outcome.kind === 'done') {
      saveOrder({ name, view: outcome.view, check: checkOf(outcome.view, Date.now()) })
    } else if (outcome.kind === 'unknown') {
      saveOrder({ name, view: order, check: 'unknown' })
    } else {
      removeOrder(order.id)
      setMessage(outcome.message)
    }
    inFlight.current = false
    setDraft(null)
    setBusy(false)
  }

  const late = !stale ? '' : limit ? '시세가 늦어지고 있어요. 가격을 확인해 주세요.' : '시세가 늦거나 끊겨 참고가를 비웠어요.'
  const warning = message || (blocked && !busy ? '접수 여부를 모르는 주문부터 확인해 주세요.' : (!limit && late) || problem || late)
  const filledNotice = initial?.by === 'chat' ? `대화창이 채웠어요. 확인하고 ${SIDE_LABEL[side]}는 직접 눌러 주세요.` : '초안을 담았어요. 확인하고 직접 넣어 주세요.'
  const notice = warning || (filled ? filledNotice : '')
  const quoteButton = (of: Side, label: string, value: number | null) => (
    <button type="button" className={of === 'BUY' ? 'buy' : 'sell'} aria-pressed={side === of} disabled={value === null} onClick={() => edit({ side: of, limit: value! })}>
      <span>{label}</span>
      <strong>{value === null ? '–' : formatNumber(value)}</strong>
    </button>
  )

  return (
    <section className="order-panel" aria-labelledby="order-title" data-agent="fill-only">
      <header>
        <h2 id="order-title">주문</h2>
        <span className="order-tag">가상 주문</span>
      </header>

      <form onSubmit={review} noValidate>
        <div className="quotes">
          {quoteButton('SELL', '팔기', bestBid)}
          {quoteButton('BUY', '사기', bestAsk)}
        </div>

        <div className="field">
          <label htmlFor="order-price">지정가</label>
          <div className="stepper">
            <button type="button" aria-label="가격 한 호가 내리기" onClick={() => edit({ limit: stepPrice(limit, -1) })}>
              −
            </button>
            <input
              id="order-price"
              inputMode="numeric"
              autoComplete="off"
              maxLength={11}
              value={limit ? formatNumber(limit) : ''}
              onChange={(event) => edit({ limit: parseAmount(event.target.value) })}
            />
            <button type="button" aria-label="가격 한 호가 올리기" onClick={() => edit({ limit: stepPrice(limit, 1) })}>
              +
            </button>
          </div>
        </div>

        <div className="field">
          <label htmlFor="order-quantity">수량</label>
          <div className="stepper">
            <button type="button" aria-label="수량 1주 줄이기" onClick={() => edit({ quantity: Math.max(quantity - 1, 1) })}>
              −
            </button>
            <input
              id="order-quantity"
              inputMode="numeric"
              autoComplete="off"
              maxLength={9}
              value={quantity ? formatNumber(quantity) : ''}
              onChange={(event) => edit({ quantity: parseAmount(event.target.value) })}
            />
            <button type="button" aria-label="수량 1주 늘리기" onClick={() => edit({ quantity: quantity + 1 })}>
              +
            </button>
          </div>
        </div>

        <div className="percents">
          {PERCENTS.map((percent) => (
            <button key={percent} type="button" onClick={() => edit({ quantity: Math.floor((max * percent) / 100) })}>
              {percent === 100 ? '최대' : `${percent}%`}
            </button>
          ))}
        </div>

        <dl className="order-summary">
          <div>
            <dt>주문 금액</dt>
            <dd>{formatNumber(limit * quantity)}원</dd>
          </div>
          <div>
            <dt>{side === 'BUY' ? '쓸 수 있는 돈' : '팔 수 있는 수량'} (예시)</dt>
            <dd>{side === 'BUY' ? `${formatNumber(capacity.cash)}원` : `${formatNumber(capacity.sellableQuantity)}주`}</dd>
          </div>
        </dl>

        <p className="order-notice" data-tone={warning ? undefined : 'info'} role="status">
          {notice}
        </p>
        <button ref={orderButton} type="submit" className={`order-button ${side === 'BUY' ? 'buy' : 'sell'}`} disabled={busy || blocked || !!problem}>
          {SIDE_LABEL[side]}
        </button>
        <p className="order-ai sub">AI는 값만 채워요. 매수·매도는 직접 눌러 주세요.</p>
      </form>

      <TrackedOrders />

      {draft && <ConfirmOrderDialog name={name} draft={draft} busy={busy} onCancel={() => setDraft(null)} onConfirm={() => send(draft)} />}
    </section>
  )
}

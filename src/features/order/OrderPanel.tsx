import { useEffect, useRef, useState, type FormEvent } from 'react'
import { formatNumber } from '../../shared/format'
import type { Venue } from '../market/types'
import { useLiveCapacity } from './live'
import { setOrderQuote } from './quote'
import { clearRefused, dropOtherDraft, setOrderWriting, startOrderReview, useReview } from './review'
import { askedPrice, maxQuantity, MIN_PRICE, orderProblem, parseAmount, SIDE_LABEL, stepPrice } from './rules'
import { blockedText, orderTarget, permitProblem, useOrderTarget, usePermit } from './target'
import { isBlocking, useOrders } from './tracked'
import { TrackedOrders } from './TrackedOrders'
import type { Side } from './types'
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
  /** 시세 서버에 닿기 전이라 호가와 참고가가 예시 값이다. 주문 칸에는 채우지 않는다 */
  sample?: boolean
  /** 보고 있는 시장. 주문도 이 거래소로 간다 */
  venue: Venue
  /** 이 시세로는 새 주문을 낼 수 없는 까닭. 괜찮으면 빈 글이고, 있으면 단추를 막는다 */
  quoteBlock?: string
  /** 막지는 않지만 알릴 것 */
  quoteNote?: string
  /** 주문 초안의 '주문 칸에 담기'나 AI 요청으로 열었을 때의 처음 값 */
  initial?: { side: Side; quantity: number; limitPrice?: number }
}

const PERCENTS = [10, 25, 50, 100]
/** 개인 체결통보가 붙지 않았을 때 다시 묻는 간격 */
const RECHECK = 10_000

/**
 * 지정가 주문서. 사용자가 확인 창(OrderReview)에서 눌러야만 보낸다.
 * 밖(대화창, 음성)에서는 처음 값을 채우고 확인 창을 여는 데까지만 한다. 종목이 바뀌거나 새로 담으면 key로 새로 만든다.
 * initial은 새로 만들 때의 처음 값일 뿐이고, 만든 뒤에는 밖에서 바꿀 수 없다
 */
export function OrderPanel({ symbol, name, price: givenPrice, bestAsk: givenAsk, bestBid: givenBid, stale = false, sample = false, venue, quoteBlock = '', quoteNote = '', initial }: Props) {
  const target = useOrderTarget()
  const orders = useOrders()
  const ready = target?.ready === true
  const accountId = target?.ready ? target.accountId : undefined
  const feedOff = target?.ready === true && !target.feed
  // 실제 계좌로 나가므로 예시 시세는 채우거나 누르게 하지 않는다
  const price = sample ? null : givenPrice
  const bestAsk = sample ? null : givenAsk
  const bestBid = sample ? null : givenBid
  const [side, setSide] = useState<Side>(initial?.side ?? 'BUY')
  // 사람이 넣은 값이 먼저다. 그전에는 처음 받은 참고가를 그대로 두어 시세를 따라 움직이지 않게 하고, 시세가 늦어지면 비운다.
  // 양쪽 호가가 있을 때만 새로 채운다
  const quoted = bestAsk !== null && bestBid !== null
  const [typed, setTyped] = useState<number | null>(initial?.limitPrice ?? null)
  const [adopted, setAdopted] = useState(quoted ? price : null)
  if (price === null ? adopted !== null : adopted === null && quoted) setAdopted(price)
  const limit = typed ?? adopted ?? 0
  const [quantity, setQuantity] = useState(initial?.quantity ?? 1)
  const [filled, setFilled] = useState(initial !== undefined)
  const { review: reviewing, busy: working, refused } = useReview()
  const busy = working !== null
  const [message, setMessage] = useState('')
  // 화면이 다시 그려지기 전의 두 번째 클릭도 막는다
  const inFlight = useRef(false)
  const orderButton = useRef<HTMLButtonElement>(null)
  const opened = useRef(false)

  // 여기서 연 확인 창이 닫히면 초점을 주문 단추로 돌린다
  useEffect(() => {
    if (!opened.current || reviewing || busy) return
    opened.current = false
    orderButton.current?.focus()
  }, [reviewing, busy])

  useEffect(() => {
    if (!feedOff) return
    const timer = setInterval(() => void orderTarget(), RECHECK)
    return () => clearInterval(timer)
  }, [feedOff])

  // 종목이 바뀌거나 새로 담겨 이 칸이 없어지면, 적던 값도 없다
  useEffect(() => () => setOrderWriting(false), [])

  useEffect(() => dropOtherDraft(symbol, venue), [symbol, venue])
  // 확인 창이 떠 있는 동안에도 이 시세가 살아 있는지 확인 창이 볼 수 있게 한다
  useEffect(() => {
    setOrderQuote({ symbol, venue, block: quoteBlock })
    return () => setOrderQuote(null)
  }, [symbol, venue, quoteBlock])

  const liveCapacity = useLiveCapacity(accountId, symbol, askedPrice(limit), orders)
  const capacity = liveCapacity ?? null
  // 매수 참고값은 지정가마다 다르다. 지금 가격의 것이 오기 전에는 보이지 않는다
  const shown = side === 'BUY' && capacity?.at !== askedPrice(limit) ? null : capacity
  const checking = !target ? '주문 서버를 확인하는 중이에요.' : ready && liveCapacity === undefined ? '주문 가능 금액을 확인하는 중이에요.' : ''
  const permit = usePermit(accountId, symbol, venue === 'INTEGRATED' ? null : venue)
  const max = Math.min(maxQuantity(side, limit, shown), permit?.maxQuantity ?? Infinity)
  const problem = orderProblem(side, limit, quantity, capacity) || (venue !== 'INTEGRATED' && permitProblem(permit, venue, quantity))
  const blocked = orders.some(isBlocking)

  const edit = (next: { side?: Side; limit?: number; quantity?: number }) => {
    if (next.side !== undefined) setSide(next.side)
    if (next.limit !== undefined) setTyped(next.limit)
    if (next.quantity !== undefined) setQuantity(next.quantity)
    setOrderWriting(true)
    setMessage('')
    clearRefused()
    setFilled(false)
  }

  // 초안을 만들고 확인 창을 띄운다. 아직 주문은 나가지 않는다
  async function review(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current || busy || blocked || problem || checking || quoteBlock || venue === 'INTEGRATED' || !ready) return
    inFlight.current = true
    setMessage('')
    const result = await startOrderReview({ symbol, venue, side, quantity, orderType: 'LIMIT', limitPrice: limit }, name)
    if (result.ok) opened.current = true
    else setMessage(result.message)
    inFlight.current = false
  }

  const late = !stale ? '' : limit ? '시세가 늦어지고 있어요. 가격을 확인해 주세요.' : '시세가 늦거나 끊겨 참고가를 비웠어요.'
  const notSent = refused?.symbol === symbol ? refused.message : ''
  const warning = message || notSent || (blocked && !busy ? '접수 여부를 모르는 주문부터 확인해 주세요.' : (!limit && late) || problem || late)
  const closed = target && !target.ready ? target.reason : null
  const unread = ready && liveCapacity === null ? '주문 가능 금액을 확인하지 못했어요. 주문할 때 서버가 다시 확인해요.' : ''
  // 보내려다 안 보낸 것은 막힌 까닭보다 먼저 알린다
  const notice =
    notSent || (closed ? blockedText(closed) : '') || (ready ? quoteBlock : '') || warning || checking || (ready ? quoteNote : '') || unread || (filled ? '초안을 담았어요. 확인하고 직접 넣어 주세요.' : '')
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
        {ready && <span className="order-tag live">{venue === 'INTEGRATED' ? '' : `${venue} `}실전 주문</span>}
      </header>
      {feedOff && <p className="order-feed sub">개인 체결통보 미연결</p>}

      <form onSubmit={review} noValidate>
        <div className="quotes">
          {quoteButton('SELL', '팔기', bestBid)}
          {quoteButton('BUY', '사기', bestAsk)}
        </div>

        <div className="field">
          <label htmlFor="order-price">지정가</label>
          <div className="stepper">
            <button type="button" aria-label="가격 한 호가 내리기" disabled={limit <= MIN_PRICE} onClick={() => edit({ limit: stepPrice(limit, -1) })}>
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
            <button type="button" aria-label="가격 한 호가 올리기" disabled={!limit} onClick={() => edit({ limit: stepPrice(limit, 1) })}>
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
          {PERCENTS.map((percent) => {
            const shares = Math.floor((max * percent) / 100)
            return (
              <button key={percent} type="button" disabled={!shown || shares < 1} onClick={() => edit({ quantity: shares })}>
                {percent === 100 ? '최대' : `${percent}%`}
              </button>
            )
          })}
        </div>

        <dl className="order-summary">
          <div>
            <dt>주문 금액</dt>
            <dd>{formatNumber(limit * quantity)}원</dd>
          </div>
          <div>
            <dt>
              {side === 'BUY' ? '쓸 수 있는 돈' : '팔 수 있는 수량'}
              {side === 'BUY' && ' (참고)'}
            </dt>
            <dd>{!shown ? '–' : side === 'BUY' ? `${formatNumber(shown.cash)}원` : `${formatNumber(shown.sellableQuantity)}주`}</dd>
          </div>
        </dl>

        <p className="order-notice" data-tone={warning || closed || quoteBlock ? undefined : 'info'} role="status">
          {notice}{' '}
          {closed === 'ACCOUNT_REQUIRED' && <a href="#mypage">계좌 연결하기</a>}
          {closed === 'ORDER_LOCKED' && <a href="#mypage">마이페이지에서 로그아웃</a>}
          {closed === 'UNKNOWN' && (
            <button type="button" className="order-recheck" onClick={() => void orderTarget()}>
              다시 확인
            </button>
          )}
        </p>
        <button ref={orderButton} type="submit" className={`order-button ${side === 'BUY' ? 'buy' : 'sell'}`} disabled={busy || blocked || !!problem || !!checking || !!quoteBlock || !ready}>
          {SIDE_LABEL[side]}
        </button>
        <p className="order-ai sub">AI는 채우기만 해요. 매수·매도는 직접 눌러 주세요.</p>
      </form>

      <TrackedOrders />
    </section>
  )
}

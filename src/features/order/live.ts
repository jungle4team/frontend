// 실전 주문(backend docs/live-order-guard.md, live-receipt-recovery.md). 실제 계좌로 나간다.
// 보내는 것은 submitLive 하나이고 확인 창의 단추만 부른다. 결과를 모르면 다시 보내지 않는다
import { useEffect, useState, useSyncExternalStore } from 'react'
import { readApiResponse, type ApiError, type ApiResult } from '../../shared/api/response'
import { createStore } from '../../shared/store'
import type { TodayOrder } from '../account/types'
import { currentSession, refreshSession } from '../auth/session'
import { askedPrice } from './rules'
import { venueOf, type Capacity, type LiveReview, type OrderState, type OrderVenue, type OrderView, type Terms } from './types'

type LiveStatus = { review: LiveReview; state: OrderState }

const base = (accountId: number) => `/api/accounts/${accountId}/live-orders`
/** 주문 거래일. 한국 날짜다 */
export const tradingDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date())

const NETWORK: ApiError = { status: 0, code: 'NETWORK', message: '' }

export function liveErrorText(error: ApiError): string {
  if (error.status === 0 || error.status >= 500) return '주문 서버에 연결할 수 없어요.'
  if (error.code === 'CSRF_INVALID') return '로그인 정보가 바뀌었어요. 다시 눌러 주세요.'
  if (error.status === 401) return '로그인이 필요해요.'
  if (error.status === 404) return '이 서버에서는 실전 주문을 쓸 수 없어요.'
  // 권한, 30분 잠금, 주문 조건은 서버가 까닭을 message에 담아 준다
  return error.message || '주문 서버가 요청을 처리하지 못했어요.'
}

export async function call<T>(path: string, body?: unknown, post = body !== undefined): Promise<ApiResult<T>> {
  const session = currentSession()
  const token = session.status === 'member' ? session.me.csrfToken : ''
  try {
    const result = await readApiResponse<T>(
      await fetch(path, {
        method: post ? 'POST' : 'GET',
        headers: post ? { 'X-CSRF-TOKEN': token, ...(body !== undefined && { 'Content-Type': 'application/json' }) } : undefined,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      }),
    )
    // 토큰이 바뀌었으면 새로 받아 둔다. 요청은 사람이 다시 누른다
    if (!result.ok && result.error.code === 'CSRF_INVALID') void refreshSession()
    return result
  } catch {
    return { ok: false, error: NETWORK }
  }
}

/** 화면이 쓰는 주문 모양으로 옮긴다. review는 확인할 때 서버에 그대로 돌려보낸다 */
function toView({ review, state }: LiveStatus, limitPrice = review.terms.limitPrice ?? 0): OrderView {
  const { clientOrderId, symbol, side, quantity } = review.terms
  return {
    id: review.id,
    terms: { clientOrderId, symbol, side, quantity, limitPrice },
    expiresAt: review.expiresAt,
    state,
    cancelPending: false,
    filledQuantity: 0,
    remainingQuantity: quantity,
    live: review,
  }
}

const isStatus = (data: LiveStatus | undefined): data is LiveStatus => Boolean(data?.state && data.review?.terms)

async function draft(accountId: number, terms: LiveReview['terms'], limitPrice?: number): Promise<ApiResult<OrderView>> {
  const result = await call<LiveStatus>(`${base(accountId)}/drafts`, terms)
  if (!result.ok) return result
  return { ok: true, data: isStatus(result.data) ? toView(result.data, limitPrice) : undefined }
}

export const createLiveDraft = (accountId: number, venue: OrderVenue, { clientOrderId, symbol, side, quantity, limitPrice }: Terms) =>
  draft(accountId, { clientOrderId, tradingDay: tradingDay(), kind: 'LIMIT', venue, symbol, side, quantity, limitPrice, originalClientOrderId: null })

/** 서버가 만든 초안이 부탁한 그대로인가. 다르면 확인 창을 띄우지 않는다. NXT를 골랐는데 거래소가 없는 답도 다른 것이다 */
export function matchesDraft({ state, live }: OrderView, accountId: number, venue: OrderVenue, asked: Terms): boolean {
  const { terms } = live
  return (
    state === 'DRAFT' &&
    live.accountId === accountId &&
    terms.kind === 'LIMIT' &&
    venueOf(live) === venue &&
    terms.clientOrderId === asked.clientOrderId &&
    terms.symbol === asked.symbol &&
    terms.side === asked.side &&
    terms.quantity === asked.quantity &&
    terms.limitPrice === asked.limitPrice
  )
}

const refuse = (message: string): ApiResult<OrderView> => ({ ok: false, error: { status: 409, code: 'NOT_CANCELABLE', message } })

/**
 * 낸 주문의 남은 수량을 취소하는 초안. 당일 주문을 새로 읽어, 서버가 취소할 수 있다고 한 그 행의 번호와 남은 수량을 그대로 보낸다
 * (backend docs/krx-live-frontend.md). 종목이나 가격으로 원주문을 짐작하지 않는다
 */
export async function createLiveCancel(order: OrderView): Promise<ApiResult<OrderView>> {
  const { accountId, terms } = order.live
  const today = await call<{ history: { orders: TodayOrder[] } }>(`/api/accounts/${accountId}/orders/today`)
  if (!today.ok) return today
  const rows = today.data?.history?.orders?.filter((row) => row.orderId === order.id) ?? []
  const [row] = rows
  if (rows.length !== 1) return refuse('오늘 주문 내역에서 이 주문을 찾지 못했어요. 한국투자증권 앱에서 확인해 주세요.')
  if (terms.kind !== 'LIMIT' || row.symbol !== terms.symbol || row.side !== terms.side || row.venue !== venueOf(order.live))
    return refuse('선택한 주문과 오늘 주문 내역의 종목·방향·거래소가 달라 취소를 중단했어요.')
  if (!Number.isSafeInteger(row.remainingQuantity) || row.remainingQuantity < 1 || row.remainingQuantity > terms.quantity ||
      row.remainingQuantity > order.remainingQuantity || row.quantity !== terms.quantity)
    return refuse('원주문과 남은 수량을 다시 확인해 주세요.')
  if (row.cancelable !== true || row.clientOrderId !== terms.clientOrderId || !row.orderNo) return refuse('지금은 취소할 수 없어요. 주문 상태를 확인하고 있어요.')
  const asked = {
    clientOrderId: crypto.randomUUID(),
    tradingDay: terms.tradingDay,
    kind: 'CANCEL' as const,
    venue: venueOf(order.live),
    symbol: row.symbol,
    side: row.side,
    quantity: row.remainingQuantity,
    limitPrice: null,
    originalClientOrderId: row.clientOrderId,
    originalOrderNo: row.orderNo,
  }
  const result = await draft(accountId, asked, order.terms.limitPrice)
  if (!result.ok) return result.error.reason === 'REVIEW_MISMATCH' ? refuse('그사이 주문 상태가 바뀌었어요. 상태를 확인한 뒤 다시 눌러 주세요.') : result
  // 서버가 돌려준 취소 대상이 다르면 확인 창을 띄우지 않는다
  const made = result.data?.live
  const same = result.data?.state === 'DRAFT' && made?.accountId === accountId && (Object.keys(asked) as (keyof typeof asked)[]).every((key) => made.terms[key] === asked[key])
  return same ? result : refuse('주문 서버가 돌려준 취소 내용이 요청과 달라 확인 창을 열지 않았어요.')
}

const find = (order: OrderView) => call<LiveStatus>(`${base(order.live!.accountId)}/${order.id}`)

/** 거절됐는지 접수됐는지 서버에 적힌 상태로 가린다 */
async function settle(order: OrderView, error: ApiError): Promise<SubmitOutcome> {
  const found = await find(order)
  if (!found.ok || !isStatus(found.data)) return { kind: 'unknown' }
  const { state } = found.data
  if (state === 'SUBMITTING' || state === 'UNKNOWN') return { kind: 'unknown' }
  if (state === 'DRAFT' || state === 'REJECTED') return { kind: 'refused', message: liveErrorText(error) }
  return { kind: 'done', view: toView(found.data, order.terms.limitPrice) }
}

/**
 * 확인 창에서 누른 뒤에만 부른다. 4xx라고 모두 거절이 아니다.
 * 409 OUTCOME_UNKNOWN은 한투에 보낸 뒤 답을 못 받은 것이고, 답이 끊기거나 5xx면 서버가 아직 처리 중일 수 있다
 */
export type SubmitOutcome =
  | { kind: 'done'; view: OrderView }
  | { kind: 'refused'; message: string }
  | { kind: 'unknown' }

export async function submitLive(order: OrderView): Promise<SubmitOutcome> {
  const review = order.live!
  const result = await call<LiveStatus>(`${base(review.accountId)}/${review.id}/submit`, { review, confirmed: true })
  if (result.ok) return isStatus(result.data) ? { kind: 'done', view: toView(result.data, order.terms.limitPrice) } : { kind: 'unknown' }
  const { status, code } = result.error
  if (code === 'OUTCOME_UNKNOWN' || status === 0 || status === 408 || status >= 500) return { kind: 'unknown' }
  // 요청을 받기 전에 막은 것들이다. KRX_와 NXT_로 시작하는 코드는 한투에 보내기 전의 시세·가격 검사다
  if (code === 'ORDER_LOCKED' || code.startsWith('KRX_') || code.startsWith('NXT_') || code === 'CSRF_INVALID' || status === 400 || status === 401 || status === 404) {
    return { kind: 'refused', message: liveErrorText(result.error) }
  }
  return settle(order, result.error)
}

export type Lookup = { view: OrderView; manual: boolean }

/** 상태를 다시 읽는다. 접수 여부를 모르면 서버에 대조를 부탁한다. 대조는 주문을 보내지 않는다.
 *  busy는 서버에 닿지 못했거나 서버가 바쁜 것이라 나중에 다시 읽어 볼 만하고, null은 다시 읽어도 같다 */
export async function findLive(order: OrderView): Promise<Lookup | 'busy' | null> {
  const found = await find(order)
  if (!found.ok) return found.error.status === 0 || found.error.status >= 500 ? 'busy' : null
  if (!isStatus(found.data)) return null
  const view = toView(found.data, order.terms.limitPrice)
  if (view.state !== 'SUBMITTING' && view.state !== 'UNKNOWN') return { view, manual: false }
  const recovered = await call<{ state: OrderState; manualReviewRequired: boolean }>(
    `${base(order.live!.accountId)}/${order.id}/recover`,
    undefined,
    true,
  )
  if (!recovered.ok || !recovered.data?.state) return { view, manual: false }
  return { view: { ...view, state: recovered.data.state }, manual: recovered.data.manualReviewRequired }
}

type CapacityData = {
  buyableAmountKrw: number
  sellableQuantity: number
  limitReference?: { limitPriceKrw: number; buyableAmountKrw: number; buyableQuantity: number } | null
}

/** 주문 가능 금액과 수량은 한투를 부른다. 주문과 호출 한도를 나눠 쓰므로 잠깐은 다시 읽지 않는다 */
const KEEP = 15_000
const capacities = new Map<string, { at: number; value: Promise<Capacity | null> }>()

/** 잊을 때마다 올린다. 보이던 금액과 수량을 다시 읽게 한다 */
const forgotten = createStore(() => 0)

export function forgetCapacity() {
  capacities.clear()
  forgotten.set(forgotten.get() + 1)
}

export function liveCapacity(accountId: number, symbol: string, limitPrice = 0): Promise<Capacity | null> {
  const price = askedPrice(limitPrice)
  const key = `${accountId}:${symbol}:${price}`
  const held = capacities.get(key)
  if (held && Date.now() - held.at < KEEP) return held.value
  const query = `symbol=${encodeURIComponent(symbol)}${price ? `&limitPriceKrw=${price}` : ''}`
  const value = call<CapacityData>(`/api/accounts/${accountId}/order-capacity?${query}`).then((result) => {
    const data = result.ok ? result.data : undefined
    if (typeof data?.buyableAmountKrw === 'number' && typeof data.sellableQuantity === 'number') {
      // 지정가 참고값이 없으면 시장가 기준 금액이다. 어느 쪽이든 승인이 아니라 참고다
      const limit = price && data.limitReference?.limitPriceKrw === price ? data.limitReference : undefined
      return {
        cash: limit?.buyableAmountKrw ?? data.buyableAmountKrw,
        sellableQuantity: data.sellableQuantity,
        quantity: limit?.buyableQuantity,
        at: price,
      }
    }
    // 실패는 기억하지 않는다
    capacities.delete(key)
    return null
  })
  capacities.set(key, { at: Date.now(), value })
  return value
}

/** 가격을 치는 동안에는 묻지 않는다 */
const PAUSE = 600

/** undefined는 읽는 중, null은 읽지 못함. accountId가 없으면 읽지 않는다. 새 가격의 값이 오기 전에는 앞 값을 준다 */
export function useLiveCapacity(accountId: number | undefined, symbol: string, limitPrice: number, round: unknown): Capacity | null | undefined {
  const [held, setHeld] = useState<{ key: string; value: Capacity | null }>()
  const key = `${accountId}:${symbol}`
  const [price, setPrice] = useState(limitPrice)
  const forgets = useSyncExternalStore(forgotten.subscribe, forgotten.get, forgotten.get)
  useEffect(() => {
    const timer = setTimeout(() => setPrice(limitPrice), PAUSE)
    return () => clearTimeout(timer)
  }, [limitPrice])
  useEffect(() => {
    if (accountId === undefined) return
    let gone = false
    void liveCapacity(accountId, symbol, price).then((value) => {
      if (!gone) setHeld({ key, value })
    })
    return () => {
      gone = true
    }
  }, [accountId, symbol, price, key, round, forgets])
  return accountId !== undefined && held?.key === key ? held.value : undefined
}

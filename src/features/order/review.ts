// 주문 확인 한 건. 주문 칸의 단추와 AI가 같은 길로 초안을 만들고 확인 창을 띄운다.
// 주문을 보내는 것은 confirmReview 하나이고, 확인 창의 주문 단추만 부른다
import { useSyncExternalStore } from 'react'
import { createStore } from '../../shared/store'
import { tradingDay } from '../market/tradingDay'
import { currentQuote, draftBlock, sendBlock } from './quote'
import { reloadAccount } from '../account/live'
import type { Venue } from '../market/types'
import { createLiveCancel, createLiveDraft, forgetCapacity, liveCapacity, liveErrorText, matchesDraft, submitLive } from './live'
import { refreshLive } from './refresh'
import { orderProblem } from './rules'
import { blockedText, orderPermit, orderTarget, permitProblem } from './target'
import { checkOf, currentOrders, isBlocking, markCanceling, removeOrder, saveOrder, settleSubmit, type Tracked } from './tracked'
import type { OrderVenue, OrderView, Side } from './types'

export type ReviewParams = {
  symbol: string
  venue: OrderVenue
  side: Side
  quantity: number
  orderType: 'MARKET' | 'LIMIT'
  /** 시장가는 null. 현재가로 바꿔 넣지 않는다 */
  limitPrice: number | null
}

export type ReviewState = {
  /** said는 AI에게 말하거나 적은 문장. 사람이 주문 칸에서 연 확인에는 없다 */
  review: { name: string; draft: OrderView; said?: string } | null
  busy: 'draft' | 'send' | null
  /** 지금 검토를 AI 요청이 열었다. 새 말이 왔을 때 사람이 연 것은 멈추지 않는다 */
  byAgent: boolean
  /** 만드는 중이거나 확인 중인 새 주문의 종목과 거래소. 취소 요청에는 없다 */
  at?: { symbol: string; venue: OrderVenue }
  /** 서버가 받지 않은 주문. 그 종목의 주문 칸에 보인다 */
  refused: { symbol: string; message: string } | null
}

export type ReviewResult = { ok: true } | { ok: false; message: string }

const positive = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0

/** AI가 보낸 open_order_review의 params. 다섯 값이 모두 맞지 않으면 null이고 검토를 시작하지 않는다. 거래소는 AI가 정하지 않는다 */
export function readOrderParams(value: unknown): Omit<ReviewParams, 'venue'> | null {
  if (!value || typeof value !== 'object') return null
  const { symbol, side, quantity, order_type: orderType, limit_price: limitPrice } = value as Record<string, unknown>
  if (typeof symbol !== 'string' || !/^[0-9A-Z]{6}$/.test(symbol)) return null
  if (side !== 'BUY' && side !== 'SELL') return null
  if (!positive(quantity)) return null
  if (orderType === 'MARKET' && limitPrice === null) return { symbol, side, quantity, orderType, limitPrice }
  if (orderType === 'LIMIT' && positive(limitPrice)) return { symbol, side, quantity, orderType, limitPrice }
  return null
}

/** 서버가 막은 까닭 가운데 주문 가능 금액·수량이 맞지 않는 것 */
const CAPACITY_REASONS = ['INSUFFICIENT_BUYING_POWER', 'INSUFFICIENT_SELLABLE', 'CAPACITY_STALE']

const IDLE: ReviewState = { review: null, busy: null, byAgent: false, refused: null }
const store = createStore<ReviewState>(() => IDLE)

export const reviewState = store.get
export const useReview = () => useSyncExternalStore(store.subscribe, store.get)

/** 몇 번째 검토인지. 늦게 온 옛 초안을 버리는 데 쓴다 */
let turn = 0

const STALE = '새 요청이 있어 앞의 주문 확인은 멈췄어요.'
const fail = (message: string): ReviewResult => ({ ok: false, message })

const userStarts = new Set<() => void>()

/** 사람이 주문 확인을 직접 시작할 때 알린다. 기다리던 AI 주문을 버리는 데 쓴다 */
export function onUserReview(listener: () => void) {
  userStarts.add(listener)
}

/** 사람이 연 확인이 진행 중인가(초안 만드는 중, 확인 창, 보내는 중). AI 주문은 이때 화면을 바꾸지 않는다 */
export function userReviewing() {
  const { busy, review, byAgent } = store.get()
  return !byAgent && (busy !== null || review !== null)
}

let writing = false

/** 주문 칸에 사람이 적던 값이 있는가. AI 주문이 그 값을 덮어쓰지 않게 한다 */
export const orderWriting = () => writing

export function setOrderWriting(next: boolean) {
  writing = next
}

/** 초안을 만들고 확인 창을 띄운다. 주문은 나가지 않는다. AI 요청이면 사람이 말한 문장(said)을 초안과 함께 둔다 */
export async function startOrderReview({ symbol, venue, side, quantity, orderType, limitPrice }: ReviewParams, name: string, said?: string): Promise<ReviewResult> {
  const byAgent = said !== undefined
  if (!byAgent) userStarts.forEach((listener) => listener())
  if (store.get().busy === 'send') return fail('앞의 주문을 보내는 중이에요.')
  const mine = ++turn
  // 열려 있던 확인 창은 닫는다. 옛 조건으로 누를 수 없게 한다
  store.set(IDLE)
  if (orderType !== 'LIMIT' || limitPrice === null) return fail('지금 주문 칸은 지정가만 돼요. 시장가 주문 확인은 아직 열 수 없어요.')

  const at = { symbol, venue }
  store.set({ ...IDLE, busy: 'draft', byAgent, at })
  let message: string
  try {
    const target = await orderTarget()
    if (mine !== turn) return fail(STALE)
    if (!target.ready) {
      store.set(IDLE)
      return fail(blockedText(target.reason))
    }
    // 계좌를 확인한 뒤에 본다. 다른 계좌의 모르는 주문이 이 계좌의 주문을 막지 않는다
    if (currentOrders().some(isBlocking)) {
      store.set(IDLE)
      return fail('접수 여부를 모르는 주문부터 확인해 주세요.')
    }
    const [capacity, permit] = await Promise.all([liveCapacity(target.accountId, symbol, limitPrice), orderPermit(at)])
    if (mine !== turn) return fail(STALE)
    const problem = orderProblem(side, limitPrice, quantity, capacity) || permitProblem(permit, venue, quantity) || draftBlock(symbol, venue)
    if (problem) {
      store.set(IDLE)
      return fail(problem)
    }
    const terms = { clientOrderId: crypto.randomUUID(), symbol, side, limitPrice, quantity }
    const result = await createLiveDraft(target.accountId, venue, terms)
    if (mine !== turn) return fail(STALE)
    if (result.ok && result.data && matchesDraft(result.data, target.accountId, venue, terms)) {
      store.set({ ...IDLE, byAgent, at, review: { name, draft: result.data, said } })
      return { ok: true }
    }
    if (result.ok) message = result.data ? '주문 서버가 돌려준 조건이 요청과 달라 확인 창을 열지 않았어요.' : '주문 서버의 응답을 확인할 수 없어요.'
    else {
      message = liveErrorText(result.error)
      // 가능 금액이나 수량이 달라진 것이면 화면의 값도 새로 읽는다
      if (CAPACITY_REASONS.includes(result.error.reason ?? '')) forgetCapacity()
    }
  } catch {
    if (mine !== turn) return fail(STALE)
    message = '주문 서버에 연결할 수 없어요.'
  }
  store.set(IDLE)
  return fail(message)
}

/** 낸 실전 주문을 취소하는 확인 창을 띄운다. 접수 여부를 모르는 다른 주문이 있어도 취소는 막지 않는다 */
export async function startCancelReview({ name, view }: Tracked): Promise<ReviewResult> {
  userStarts.forEach((listener) => listener())
  if (store.get().busy === 'send') return fail('앞의 주문을 보내는 중이에요.')
  const mine = ++turn
  store.set({ ...IDLE, busy: 'draft' })
  const target = await orderTarget()
  if (mine !== turn) return fail(STALE)
  if (!target.ready || target.accountId !== view.live.accountId) {
    store.set(IDLE)
    return fail(target.ready ? '지금 주문 계좌의 주문이 아니에요.' : blockedText(target.reason))
  }
  const result = await createLiveCancel(view)
  if (mine !== turn) return fail(STALE)
  if (result.ok && result.data) {
    store.set({ ...IDLE, review: { name, draft: result.data } })
    return { ok: true }
  }
  store.set(IDLE)
  return fail(result.ok ? '주문 서버의 응답을 확인할 수 없어요.' : liveErrorText(result.error))
}

/** 확인 창의 주문 단추. 한 번만 보낸다. 응답을 못 받으면 다시 보내지 않고 모르는 주문으로 남긴다 */
export async function confirmReview() {
  const { review, busy } = store.get()
  if (!review || busy) return
  const { name, draft } = review
  // 확인할 수 있는 시간이 지난 초안은 보내지 않는다. 다시 눌러 새 초안을 확인한다
  if (!(Date.now() < Date.parse(draft.expiresAt))) {
    turn++
    store.set({ ...IDLE, refused: { symbol: draft.terms.symbol, message: '확인할 수 있는 시간이 지나 주문을 보내지 않았어요. 다시 확인해 주세요.' } })
    return
  }
  const mine = turn
  store.set({ ...IDLE, review, busy: 'send' })
  // 검토하는 사이에 계좌나 상태가 바뀌었으면 보내지 않는다
  const target = await orderTarget()
  // 확인하는 동안 로그아웃하거나 계정이 바뀌었으면 보내지도, 화면에 적지도 않는다
  if (mine !== turn) return
  if (!target.ready || target.accountId !== draft.live.accountId) {
    const why = target.ready ? '주문 계좌가 바뀌었어요.' : blockedText(target.reason)
    store.set({ ...IDLE, refused: { symbol: draft.terms.symbol, message: `${why} 주문은 보내지 않았어요.` } })
    return
  }
  // 권한을 기다리는 중에 날짜·시세·초안이 바뀔 수 있다. 취소에는 시세 검사를 적용하지 않는다.
  const expired = !(Date.now() < Date.parse(draft.expiresAt)) || draft.live.terms.tradingDay !== tradingDay()
  const message = expired ? '확인할 수 있는 시간이 지나 주문을 보내지 않았어요. 다시 확인해 주세요.' : sendBlock(draft, currentQuote())
  if (message) {
    store.set({ ...IDLE, refused: { symbol: draft.terms.symbol, message } })
    return
  }
  saveOrder({ name, view: draft, check: 'sending' })
  const outcome = await submitLive(draft).catch(() => ({ kind: 'unknown' }) as const)
  const cancel = draft.live.terms.kind === 'CANCEL'
  // 적던 값이 이 주문으로 나갔다. 서버가 받지 않았으면 고쳐서 다시 낼 수 있게 그대로 지킨다
  if (!cancel && outcome.kind !== 'refused') writing = false
  forgetCapacity()
  let refused: ReviewState['refused'] = null
  if (outcome.kind === 'done' && cancel && checkOf(outcome.view, Date.now()) === 'ok' && outcome.view.state !== 'REJECTED') {
    // 접수된 취소 요청은 따로 남기지 않고 원래 주문에 '취소 확인 중'으로 적는다
    removeOrder(draft.id)
    markCanceling(draft, true)
  } else if (outcome.kind === 'done') {
    // 보내는 동안 체결 알림이 먼저 올 수 있다
    settleSubmit(draft.id, outcome.view)
  } else if (outcome.kind === 'unknown') {
    settleSubmit(draft.id, null)
    if (cancel) markCanceling(draft, true)
    // 다시 보내지 않고 같은 주문 번호의 상태만 읽는다
    void refreshLive(draft.id)
  } else {
    removeOrder(draft.id)
    refused = { symbol: draft.terms.symbol, message: outcome.message }
  }
  void reloadAccount()
  // 보내는 동안 로그아웃하거나 계정이 바뀌었으면 이 결과는 지금 화면의 것이 아니다
  if (mine === turn) store.set({ ...IDLE, refused })
}

export function cancelReview() {
  if (store.get().busy === 'send') return
  turn++
  store.set(IDLE)
}

/** 보는 종목이나 거래소가 바뀌면, 앞의 것으로 만들던 초안과 확인 창을 버린다. 보내는 중인 주문은 두고 결과를 받는다 */
export function dropOtherDraft(symbol: string, venue: Venue) {
  const { at } = store.get()
  if (at && (at.symbol !== symbol || at.venue !== venue)) cancelReview()
}

/** AI가 만들던 초안만 그만둔다. 사람이 만들던 것과 이미 뜬 확인 창은 둔다 */
export function cancelAgentDraft() {
  const { busy, byAgent } = store.get()
  if (busy === 'draft' && byAgent) cancelReview()
}

/** 로그아웃이나 계정이 바뀔 때 앞 사람의 확인 창을 비운다 */
export function resetReview() {
  turn++
  store.set(IDLE)
}

export function clearRefused() {
  if (store.get().refused) store.set({ ...store.get(), refused: null })
}

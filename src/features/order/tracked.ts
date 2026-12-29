// 이번 창에서 낸 주문. 접수 여부를 모르는 주문은 종목이나 탭을 바꾸고 새로고침해도 남아야
// 같은 주문을 또 내지 않는다. 같은 창에서 사용자나 계좌가 바뀔 수 있어, 낸 사람을 함께 적고
// 지금 사용자·계좌의 주문만 보여 주고 새 주문을 막는 데 쓴다
import { useSyncExternalStore } from 'react'
import { formatNumber } from '../../shared/format'
import type { OrderState, OrderView, Rejection } from './types'
import { currentSession, useSession } from '../auth/session'

/** ok는 서버가 알려 준 상태 그대로, 나머지는 우리가 확인하지 못한 경우. manual은 서버도 대조하지 못한 실전 주문 */
export type Check = 'ok' | 'sending' | 'unknown' | 'notSent' | 'missing' | 'manual'
export type Tracked = { name: string; view: OrderView; check: Check; owner?: number }

export function checkOf(view: OrderView, now: number): Check {
  if (view.state === 'UNKNOWN' || view.state === 'SUBMITTING') return 'unknown'
  // 조회했는데 초안 그대로면, 만료된 뒤에야 접수되지 않았다고 말할 수 있다
  if (view.state === 'DRAFT') return now >= Date.parse(view.expiresAt) ? 'notSent' : 'unknown'
  return 'ok'
}

/** 이런 주문이 있으면 새 주문을 막는다 */
export const isBlocking = ({ check }: Tracked) => check === 'sending' || check === 'unknown' || check === 'missing' || check === 'manual'

/** 아직 끝나지 않은 주문. 상태를 확인하거나 남은 수량을 취소할 수 있어야 한다. 실전 취소 요청은 접수되면 끝이다 */
export const isWorking = ({ check, view }: Tracked) =>
  check === 'ok' && view.live?.terms.kind !== 'CANCEL' && (view.cancelPending || view.state === 'OPEN' || view.state === 'PARTIALLY_FILLED')

/** 실전 주문은 남은 수량을 알 수 없어, 일부라도 체결됐으면 여기서 취소하지 못한다 */
export const canCancel = (order: Tracked) =>
  isWorking(order) && !order.view.cancelPending && !(order.view.live && order.view.state !== 'OPEN')

const REJECTED: Record<Rejection, string> = {
  INSUFFICIENT_CASH: '돈이 모자라요.',
  INSUFFICIENT_QUANTITY: '팔 수량이 모자라요.',
  MARKET_CLOSED: '장이 열려 있지 않아요.',
  INVALID_ORDER: '주문 내용을 확인해 주세요.',
}

export function statusText({ check, view }: Tracked): string {
  if (check === 'sending') return '보내는 중이에요.'
  if (check === 'unknown') return '접수됐는지 아직 몰라요. 다시 주문하지 말고 확인해 주세요.'
  if (check === 'missing') return '서버에 기록이 없어요. 주문 내역을 확인한 뒤 닫아 주세요.'
  if (check === 'notSent') return '접수되지 않았어요.'
  if (check === 'manual') return '접수 여부를 자동으로 확인하지 못했어요. 한국투자증권 앱에서 확인한 뒤 닫아 주세요.'
  if (view.cancelPending) return '취소를 확인하고 있어요.'
  const filled = formatNumber(view.filledQuantity)
  // 실전 주문 조회는 체결 수량을 주지 않는다
  if (view.live) {
    if (view.live.terms.kind === 'CANCEL') return view.state === 'REJECTED' ? '취소가 거절됐어요.' : '취소 요청이 접수됐어요.'
    // 조회에는 체결 수량이 없고 체결 알림이 알려 준다
    if (view.state === 'PARTIALLY_FILLED') {
      const progress = view.filledQuantity > 0 ? `${filled}주 체결, ${formatNumber(view.remainingQuantity)}주 남았어요.` : '일부 체결됐어요.'
      return `${progress} 남은 주문 취소는 한국투자증권 앱에서 해 주세요.`
    }
    if (view.state === 'CANCELED') return '취소됐어요.'
    if (view.state === 'OPEN') return '접수됐어요. 체결은 내 계좌의 오늘 주문에서 확인해 주세요.'
  }
  switch (view.state) {
    case 'PARTIALLY_FILLED':
      return `${filled}주 체결, ${formatNumber(view.remainingQuantity)}주 남았어요.`
    case 'FILLED':
      return '모두 체결됐어요.'
    case 'CANCELED':
      return view.filledQuantity > 0 ? `${filled}주 체결 뒤 취소됐어요.` : '취소됐어요.'
    case 'REJECTED':
      return `거절됐어요. ${view.rejection ? REJECTED[view.rejection] : ''}`.trim()
    default:
      return '접수됐어요. 체결을 기다려요.'
  }
}

const KEY = 'jay.orders'
const KEEP = 5

/** 저장해 둔 글을 되살린다. 보내던 중에 창이 닫혔다면 접수 여부를 모르는 주문이다 */
export function restore(saved: string | null): Tracked[] {
  try {
    const list: unknown = JSON.parse(saved ?? '[]')
    if (!Array.isArray(list)) return []
    return (list as Tracked[]).map((order) => (order.check === 'sending' ? { ...order, check: 'unknown' } : order))
  } catch {
    return []
  }
}

function load(): Tracked[] {
  try {
    return restore(sessionStorage.getItem(KEY))
  } catch {
    return []
  }
}

let orders = load()
const listeners = new Set<() => void>()

function replace(next: Tracked[]) {
  orders = next
  try {
    sessionStorage.setItem(KEY, JSON.stringify(orders))
  } catch {
    // 저장하지 못해도 이번 화면에는 남는다
  }
  listeners.forEach((listener) => listener())
}

/** 끝난 주문만 사람마다 최근 KEEP건으로 줄인다. 진행 중이거나 접수 여부를 모르는 주문은 모두 남긴다 */
function trim(list: Tracked[]) {
  const finished = new Map<number | undefined, number>()
  return list.filter((item) => {
    if (isWorking(item) || isBlocking(item)) return true
    const count = (finished.get(item.owner) ?? 0) + 1
    finished.set(item.owner, count)
    return count <= KEEP
  })
}

const signedIn = () => {
  const session = currentSession()
  return session.status === 'member' ? session.me.userId : undefined
}

/** 같은 주문이면 제자리에서 고치고, 새 주문이면 맨 위에 둔다. 확인한 결과가 바로 사라지지 않게 새 주문 때만 줄인다 */
export function saveOrder(order: Tracked) {
  const known = orders.find((item) => item.view.id === order.view.id)
  // 낸 사람은 처음 적을 때 정한다. 늦게 온 응답이 다른 사람의 목록으로 옮기지 않는다
  const owned = { ...order, owner: known ? known.owner : (order.owner ?? signedIn()) }
  replace(known ? orders.map((item) => (item === known ? owned : item)) : trim([owned, ...orders]))
}

export const removeOrder = (id: string) => replace(orders.filter((item) => item.view.id !== id))

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

let account: { userId: number; accountId: number | undefined } | null = null

/** 지금 주문이 가는 계좌. 모르거나 실전 주문이 아니면 undefined이고, 그때는 그 사람의 주문을 모두 본다 */
export function setOrderAccount(userId: number, accountId: number | undefined) {
  if (account?.userId === userId && account.accountId === accountId) return
  account = { userId, accountId }
  listeners.forEach((listener) => listener())
}

let seen: { all: Tracked[]; userId?: number; accountId?: number; list: Tracked[] } | null = null

/** 지금 사용자·계좌의 주문. 바뀐 것이 없으면 같은 배열을 돌려준다 */
export function currentOrders(): Tracked[] {
  const userId = signedIn()
  const accountId = account && account.userId === userId ? account.accountId : undefined
  if (!seen || seen.all !== orders || seen.userId !== userId || seen.accountId !== accountId) {
    const list = orders.filter((item) => item.owner === userId && (accountId === undefined || !item.view.live || item.view.live.accountId === accountId))
    seen = { all: orders, userId, accountId, list }
  }
  return seen.list
}

/** 실전 취소 요청의 원래 주문에 '취소 확인 중'을 적거나 지운다 */
export function markCanceling(cancel: OrderView, pending: boolean) {
  const original = orders.find((item) => item.view.terms.clientOrderId === cancel.live?.terms.originalClientOrderId)
  // 그사이 끝난 주문은 늦게 온 취소 접수 때문에 다시 '취소 확인 중'이 되지 않는다
  if (original && !(pending && FINAL.includes(original.view.state))) saveOrder({ ...original, view: { ...original.view, cancelPending: pending } })
}
const FINAL: OrderState[] = ['FILLED', 'CANCELED', 'REJECTED']

/** 주문이 어디까지 갔는지. 큰 값에서 작은 값으로는 되돌아가지 않는다 */
const reached = (state: OrderState) => (FINAL.includes(state) ? 3 : state === 'PARTIALLY_FILLED' ? 2 : state === 'OPEN' ? 1 : 0)

/** 체결 알림의 누적 수량을 적는다. 누계라서 더하지 않고, 늦게 온 작은 값으로 줄이지 않는다.
 *  체결됐다면 접수된 주문이므로 상태도 함께 앞으로 옮긴다 */
export function noteFill(id: string, cumulative: number) {
  const held = orders.find((item) => item.view.id === id)
  if (!held) return
  const { quantity } = held.view.terms
  const filledQuantity = Math.min(Math.max(held.view.filledQuantity, cumulative), quantity)
  if (filledQuantity === held.view.filledQuantity) return
  const filled: OrderState = filledQuantity === quantity ? 'FILLED' : 'PARTIALLY_FILLED'
  const state = reached(filled) > reached(held.view.state) ? filled : held.view.state
  const view = { ...held.view, state, filledQuantity, remainingQuantity: quantity - filledQuantity, cancelPending: state !== 'FILLED' && held.view.cancelPending }
  saveOrder({ ...held, view, check: 'ok' })
}

/** 제출 응답을 적는다. 응답은 알림과 조회보다 늦게 올 수 있어, 이미 확인한 상태와 체결 수량은 되돌리지 않는다.
 *  view가 null이면 응답을 받지 못한 것이다 */
export function settleSubmit(id: string, view: OrderView | null) {
  const held = orders.find((item) => item.view.id === id)
  if (!held) return
  if (!view) {
    if (held.check === 'sending') saveOrder({ ...held, check: 'unknown' })
    return
  }
  if (held.check !== 'sending' && reached(view.state) <= reached(held.view.state)) return
  applyLookup(id, { view, manual: false })
}

/** 서버에서 다시 읽은 실전 주문을 적는다. 끝난 상태는 되돌리지 않고, 조회에 없는 체결 수량은 둔다 */
export function applyLookup(id: string, { view, manual }: { view: OrderView; manual: boolean }) {
  const held = orders.find((item) => item.view.id === id)
  if (!held || (FINAL.includes(held.view.state) && !FINAL.includes(view.state))) return
  const filledQuantity = view.state === 'FILLED' ? view.terms.quantity : held.view.filledQuantity
  // 일부 체결을 이미 알면, 조회가 아직 접수 상태라고 해도 되돌리지 않는다
  const state = held.view.state === 'PARTIALLY_FILLED' && view.state === 'OPEN' ? held.view.state : view.state
  // 취소를 보낸 주문은 끝난 상태가 올 때까지 '취소 확인 중'으로 둔다
  const cancelPending = held.view.cancelPending && (state === 'OPEN' || state === 'PARTIALLY_FILLED')
  const next = { ...view, state, filledQuantity, remainingQuantity: view.terms.quantity - filledQuantity, cancelPending }
  const check = manual ? 'manual' : checkOf(next, Date.now())
  saveOrder({ name: held.name, view: next, check })
  // 취소가 거절됐거나 접수되지 않았으면 원래 주문을 다시 취소할 수 있게 한다
  if (next.live?.terms.kind === 'CANCEL' && (next.state === 'REJECTED' || check === 'notSent')) markCanceling(next, false)
}

export function useOrders() {
  // 로그인한 사람이 바뀌면 다시 그려야 한다
  useSession()
  return useSyncExternalStore(subscribe, currentOrders, currentOrders)
}

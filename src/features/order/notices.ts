// 실전 주문의 체결·거부 알림(backend docs/krx-live-frontend.md). 읽기와 읽음 표시만 하고 주문은 보내지 않는다
import { useSyncExternalStore } from 'react'
import { formatNumber } from '../../shared/format'
import { createStore } from '../../shared/store'
import { reloadAccount } from '../account/live'
import { refreshSession } from '../auth/session'
import { call, forgetCapacity } from './live'
import { refreshLive, refreshUnfinished } from './refresh'
import { isWorking, noteFill, type Tracked } from './tracked'
import { SIDE_LABEL } from './rules'
import { venueOf, type OrderVenue, type Side } from './types'

export type Notice = {
  id: number
  /** 주문을 만들 때 받은 review.id */
  orderId: string
  symbol: string
  /** 거래소를 알려 주지 않는 서버도 있다 */
  venue?: OrderVenue
  kind: 'FILL' | 'REJECTION'
  /** 누적 체결 수량이나 누적 거부 수량. 더하지 않는다 */
  cumulative: number
  side?: Side
  /** 그때 남은 수량. 모르면 없다 */
  remaining?: number
  /** 서버가 체결 대금으로 계산한 누적 평균 체결가. 대금을 확인하지 못했으면 없다. 지정가로 대신하지 않는다 */
  average?: number
  createdAt: string
  readAt: string | null
}

export function parseNotice(value: unknown): Notice | null {
  if (!value || typeof value !== 'object') return null
  const { id, orderId, symbol, venue, kind, cumulative, side, remainingQuantity, averageFillPriceKrw, createdAt, readAt } = value as Record<string, unknown>
  if (!Number.isSafeInteger(id) || (id as number) <= 0 || !Number.isSafeInteger(cumulative) || (cumulative as number) < 0) return null
  if (typeof orderId !== 'string' || typeof symbol !== 'string' || typeof createdAt !== 'string') return null
  if (kind !== 'FILL' && kind !== 'REJECTION') return null
  const known = {
    ...((venue === 'KRX' || venue === 'NXT') && { venue }),
    ...((side === 'BUY' || side === 'SELL') && { side }),
    ...(Number.isSafeInteger(remainingQuantity) && (remainingQuantity as number) >= 0 && { remaining: remainingQuantity }),
    ...(typeof averageFillPriceKrw === 'number' && averageFillPriceKrw > 0 && { average: averageFillPriceKrw }),
  }
  return { id, orderId, symbol, ...known, kind, cumulative, createdAt, readAt: typeof readAt === 'string' ? readAt : null } as Notice
}

export function noticeText({ kind, cumulative, side, remaining, average }: Notice): string {
  if (kind === 'FILL') {
    const left = remaining ? `, ${formatNumber(remaining)}주 남음` : ''
    const price = average === undefined ? '체결가 미확인' : `평균 ${average.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}원`
    return `${side ? `${SIDE_LABEL[side]} ` : ''}누적 ${formatNumber(cumulative)}주 체결${left}. ${price}`
  }
  // 보내기 전에 막힌 주문은 거부 수량이 0일 수 있다
  return cumulative > 0 ? `누적 ${formatNumber(cumulative)}주가 거부됐어요.` : '주문이 거부됐어요.'
}

/** 공유 시세 자리를 나눠 쓰므로 붙여 두는 종목은 이만큼까지다 */
const KEPT = 3

/** 오늘 KRX에 낸 실전 주문 가운데 아직 결과를 기다리는 것의 종목. 취소하려면 그 종목의 KRX 시세를 보고 있어야 한다 */
export const waitingSymbols = (orders: Tracked[], accountId: number, today: string): string[] => {
  const waiting = orders.filter(
    (order) => order.view.live?.accountId === accountId && venueOf(order.view.live) === 'KRX' && order.view.live.terms.tradingDay === today && (isWorking(order) || order.check === 'unknown'),
  )
  return [...new Set(waiting.map((order) => order.view.terms.symbol))].slice(0, KEPT)
}

/** 한 번에 받는 알림 수 */
const PAGE = 100

/** more는 더 앞의 알림이 남아 있을 수 있다는 뜻 */
type Held = { accountId: number | undefined; list: Notice[]; more: boolean }

const EMPTY: Held = { accountId: undefined, list: [], more: false }
const store = createStore<Held>(() => EMPTY)
export const currentNotices = () => store.get()
export const useNotices = () => useSyncExternalStore(store.subscribe, store.get, store.get)

const base = (accountId: number) => `/api/accounts/${accountId}/live-notifications`

/** 새것이 위. 같은 번호는 한 번만 둔다 */
function add(accountId: number, notices: Notice[]) {
  const { list, more } = store.get()
  const known = new Set(list.map((notice) => notice.id))
  const fresh = notices.filter((notice) => !known.has(notice.id))
  if (fresh.length) store.set({ accountId, more, list: [...fresh, ...list].sort((a, b) => b.id - a.id) })
  return fresh
}

const readList = (data: unknown): Notice[] => (Array.isArray(data) ? data.map(parseNotice).filter((notice) => notice !== null) : [])

/** 가진 것보다 앞의 알림을 한 묶음 더 읽는다. 못 읽었으면 그대로 둔다 */
export async function loadOlder() {
  const { accountId, list } = store.get()
  const oldest = list.at(-1)?.id
  if (accountId === undefined || oldest === undefined) return
  const result = await call<unknown[]>(`${base(accountId)}?before=${oldest}`)
  if (!result.ok || store.get().accountId !== accountId) return
  const notices = readList(result.data)
  add(accountId, notices)
  store.set({ ...store.get(), more: notices.length === PAGE })
}

export type Stream = {
  readyState: number
  onopen: (() => void) | null
  onerror: (() => void) | null
  addEventListener(type: 'live-notification', listener: (event: { data: string }) => void): void
  close(): void
}

const CLOSED = 2
/** 잇달아 온 알림은 묶어서 계좌를 한 번만 다시 읽는다. 잔고와 주문 조회는 한국투자증권을 부른다 */
const BATCH = 1000
const WAIT = 2000
const LONGEST = 60_000

/** 한 계좌의 알림을 받는다. 돌려준 함수를 부르면 끊고 목록을 비운다 */
export function watchNotices(accountId: number, open: (url: string) => Stream = (url) => new EventSource(url) as unknown as Stream): () => void {
  let stopped = false
  let source: Stream | undefined
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let reloadTimer: ReturnType<typeof setTimeout> | undefined
  let attempt = 0
  let loaded = false
  /** 이 계좌에서 처리한 마지막 번호 */
  let last = 0
  store.set({ accountId, list: [], more: false })

  const retry = () => {
    retryTimer = setTimeout(start, Math.min(WAIT * 2 ** attempt++, LONGEST))
  }

  function receive(data: string) {
    if (stopped) return
    let value: unknown
    try {
      value = JSON.parse(data)
    } catch {
      return
    }
    const notice = parseNotice(value)
    if (!notice) return
    last = Math.max(last, notice.id)
    if (!add(accountId, [notice]).length) return
    forgetCapacity()
    if (notice.kind === 'FILL') noteFill(notice.orderId, notice.cumulative)
    void refreshLive(notice.orderId)
    clearTimeout(reloadTimer)
    reloadTimer = setTimeout(() => void reloadAccount(), BATCH)
  }

  function connect() {
    const next = open(`${base(accountId)}/stream?after=${last}`)
    source = next
    next.onopen = () => {
      attempt = 0
      refreshUnfinished(accountId)
    }
    next.addEventListener('live-notification', (event) => receive(event.data))
    // 잠깐 끊긴 것은 브라우저가 Last-Event-ID를 보내며 다시 붙는다. 아주 닫혔을 때만 새로 만든다
    next.onerror = () => {
      if (stopped || next !== source || next.readyState !== CLOSED) return
      next.close()
      retry()
    }
  }

  // 목록을 먼저 읽는다. 다시 붙을 때도 읽어, 로그인과 계좌 권한이 살아 있는지 본다
  async function start() {
    const result = await call<unknown[]>(base(accountId))
    if (stopped) return
    if (!result.ok) {
      const { status } = result.error
      if (status === 401) void refreshSession()
      // 로그인이 끝났거나, 내 계좌가 아니거나, 알림이 없는 서버다
      if (status !== 401 && status !== 403 && status !== 404) retry()
      return
    }
    if (!loaded) {
      loaded = true
      const notices = readList(result.data)
      last = Math.max(0, ...notices.map((notice) => notice.id))
      add(accountId, notices)
      store.set({ ...store.get(), more: notices.length === PAGE })
    }
    connect()
  }

  void start()

  return () => {
    stopped = true
    clearTimeout(retryTimer)
    clearTimeout(reloadTimer)
    source?.close()
    if (store.get().accountId === accountId) store.set(EMPTY)
  }
}

/** 읽음 표시. 안 됐으면 그대로 둔다 */
export async function markRead(id: number) {
  const { accountId } = store.get()
  if (accountId === undefined) return
  const result = await call(`${base(accountId)}/${id}/read`, undefined, true)
  const now = store.get()
  if (!result.ok || now.accountId !== accountId) return
  store.set({ ...now, list: now.list.map((notice) => (notice.id === id ? { ...notice, readAt: new Date().toISOString() } : notice)) })
}

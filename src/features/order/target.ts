// 지금 실전 주문 검토를 열 수 있는지. 서버의 GET /api/trading/status만 보고 정하고, 확실하지 않으면 막는다.
// 상태 조회는 한국투자증권에 접속하지 않고 주문 활동 시간도 늘리지 않는다
import { useEffect, useSyncExternalStore } from 'react'
import { readApiResponse, type ApiResult } from '../../shared/api/response'
import { createStore } from '../../shared/store'
import { onAccountLinked } from '../auth/kisAccount'
import { currentSession, refreshSession, useSession } from '../auth/session'
import { setOrderAccount } from './tracked'

export type Blocked =
  | 'LOGIN_REQUIRED'
  | 'CONSENT_REQUIRED'
  | 'LIVE_DISABLED'
  | 'ACCOUNT_REQUIRED'
  | 'MULTIPLE_ACCOUNTS'
  | 'ORDER_LOCKED'
  | 'NO_PERMISSION'
  | 'UNKNOWN'

/** accountId는 서버가 정한 주문 계좌. feed는 개인 체결통보 구독이 유지 중인지이고, 주문 결과를 뜻하지 않는다 */
export type OrderTarget =
  | { ready: true; accountId: number; feed: boolean }
  | { ready: false; reason: Blocked; accountId?: number }

const BLOCKED_TEXT: Record<Blocked, string> = {
  LOGIN_REQUIRED: '로그인해야 주문할 수 있어요.',
  CONSENT_REQUIRED: '필수 동의를 마쳐야 주문할 수 있어요.',
  LIVE_DISABLED: '이 서버에서는 실전 주문을 할 수 없어요.',
  ACCOUNT_REQUIRED: '한국투자증권 실전계좌를 연결해야 주문할 수 있어요.',
  MULTIPLE_ACCOUNTS: '연결한 계좌가 여러 개라 주문 계좌를 정할 수 없어요.',
  ORDER_LOCKED: '30분 동안 주문이 없어 잠겼어요. 다시 로그인해 주세요.',
  NO_PERMISSION: '오늘은 이 계좌로 실전 주문을 할 수 없어요.',
  UNKNOWN: '주문 서버를 확인하지 못했어요.',
}
export const blockedText = (reason: Blocked) => BLOCKED_TEXT[reason]

const block = (reason: Blocked, accountId?: number): OrderTarget => ({ ready: false, reason, accountId })

type Status = {
  mode?: unknown
  accountId?: unknown
  accountConnected?: unknown
  orderEnabled?: unknown
  orderLocked?: unknown
  executionFeedConnected?: unknown
  reason?: unknown
}

export function readStatus(result: ApiResult<Status>): OrderTarget {
  if (!result.ok) {
    if (result.error.status === 401) return block('LOGIN_REQUIRED')
    return block(result.error.code === 'CONSENT_REQUIRED' ? 'CONSENT_REQUIRED' : 'UNKNOWN')
  }
  const data = result.data
  if (!data) return block('UNKNOWN')
  const { reason } = data
  const accountId = Number.isSafeInteger(data.accountId) && (data.accountId as number) > 0 ? (data.accountId as number) : undefined
  // 신규 주문을 중지한 서버도 본인 계좌의 체결 알림은 제공할 수 있다.
  if (data.mode === 'DISABLED') return block('LIVE_DISABLED', data.accountConnected === true ? accountId : undefined)
  if (data.mode !== 'LIVE') return block('UNKNOWN')
  if (reason === 'READY') {
    const open = data.accountConnected === true && data.orderEnabled === true && data.orderLocked === false
    return open && accountId !== undefined ? { ready: true, accountId, feed: data.executionFeedConnected === true } : block('UNKNOWN')
  }
  if (reason === 'CONSENT_REQUIRED' || reason === 'LIVE_DISABLED' || reason === 'ACCOUNT_REQUIRED' || reason === 'MULTIPLE_ACCOUNTS') return block(reason)
  if (reason === 'ORDER_LOCKED' || reason === 'NO_PERMISSION') return block(reason, accountId)
  return block('UNKNOWN')
}

/** userId가 다르면 앞 사람의 답이다. target이 null이면 아직 모른다 */
const store = createStore<{ userId?: number; target: OrderTarget | null }>(() => ({ target: null }))
/** 몇 번째 조회인지. 늦게 온 옛 답은 화면에 적지 않는다 */
let turn = 0

const signedInId = () => {
  const session = currentSession()
  return session.status === 'member' ? session.me.userId : undefined
}

async function ask(): Promise<OrderTarget> {
  try {
    const response = await fetch('/api/trading/status', { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    return readStatus(await readApiResponse<Status>(response))
  } catch {
    return block('UNKNOWN')
  }
}

/** 가장 나중에 물은 것의 답 */
let latest: Promise<OrderTarget>

/** 서버에 지금 상태를 묻는다. 주문 검토를 열기 전과 보내기 전에는 이 값을 쓴다 */
export function orderTarget(): Promise<OrderTarget> {
  latest = lookUp()
  return latest
}

async function lookUp(): Promise<OrderTarget> {
  const session = currentSession()
  if (session.status === 'guest') return block('LOGIN_REQUIRED')
  if (session.status === 'pending') return block('CONSENT_REQUIRED')
  const userId = signedInId()
  const mine = ++turn
  const target = await ask()
  // 기다리는 사이에 로그인한 사람이 바뀌었다
  if (signedInId() !== userId) return block('UNKNOWN')
  // 기다리는 사이에 더 새로 물었으면 옛 답은 쓰지 않는다. 늦게 온 READY로 주문이 나가지 않게 새 답을 따른다
  if (mine !== turn) return latest
  store.set({ userId, target })
  // 세션이 끝났거나 동의가 필요하면 로그인 상태를 다시 읽어 그 화면으로 보낸다
  if (!target.ready && (target.reason === 'LOGIN_REQUIRED' || target.reason === 'CONSENT_REQUIRED') && userId !== undefined) void refreshSession()
  // 주문 목록을 지금 계좌의 것으로 본다. 확인하지 못했을 때는 앞에서 안 대로 둔다
  if (userId !== undefined && (target.ready || target.reason !== 'UNKNOWN')) setOrderAccount(userId, target.accountId)
  return target
}

/** 탭으로 돌아오거나 계좌를 새로 연결하면 다시 묻는다. 돌려준 함수를 부르면 그만둔다 */
export function watchOrderTarget(): () => void {
  const back = () => {
    if (document.visibilityState === 'visible') void orderTarget()
  }
  document.addEventListener('visibilitychange', back)
  const off = onAccountLinked(() => {
    // 앞 계좌의 상태로는 주문하지 못하게 먼저 비운다
    store.set({ target: null })
    void orderTarget()
  })
  return () => {
    document.removeEventListener('visibilitychange', back)
    off()
  }
}

/** 화면에 보일 주문 상태. 확인하는 중이면 null. 이 훅을 쓰는 화면이 열릴 때마다 다시 묻는다 */
export function useOrderTarget(): OrderTarget | null {
  const session = useSession()
  const userId = session.status === 'member' ? session.me.userId : undefined
  const held = useSyncExternalStore(store.subscribe, store.get, store.get)
  useEffect(() => {
    void orderTarget()
  }, [session.status, userId])
  if (session.status === 'checking') return null
  if (session.status === 'guest') return block('LOGIN_REQUIRED')
  if (session.status === 'pending') return block('CONSENT_REQUIRED')
  return held.userId === userId ? held.target : null
}

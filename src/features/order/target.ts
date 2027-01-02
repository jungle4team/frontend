// 주문이 어디로 가는지. 실전 주문과 가상 주문은 백엔드에서 함께 켜지지 않는다(backend docs/after27-integration.md).
// 확실하지 않으면 '모름'으로 두고 가상이라고 적지 않는다
import { useEffect, useSyncExternalStore } from 'react'
import { readApiResponse } from '../../shared/api/response'
import { createStore } from '../../shared/store'
import { listAccounts } from '../auth/kisAccount'
import { currentSession, useSession } from '../auth/session'
import { setOrderAccount } from './tracked'

export type OrderTarget = { mode: 'virtual' } | { mode: 'live'; accountId: number } | { mode: 'unknown' }

const VIRTUAL: OrderTarget = { mode: 'virtual' }
const UNKNOWN: OrderTarget = { mode: 'unknown' }
/** 어떤 주문에도 없는 번호. 실전 주문이 켜져 있는지 물을 때만 쓴다 */
const NO_ORDER = '00000000-0000-0000-0000-000000000000'

const store = createStore<{ userId?: number; target: OrderTarget }>(() => ({ target: UNKNOWN }))

async function probe(): Promise<OrderTarget> {
  const accounts = await listAccounts()
  if (!accounts.ok) return accounts.error.status === 404 ? VIRTUAL : UNKNOWN
  // 잔고 화면과 같이 첫 번째 계좌를 쓴다. 계좌가 없어도 가상 주문 서버는 쓸 수 있다
  const account = accounts.data?.[0]
  if (!account) return VIRTUAL
  try {
    const response = await fetch(`/api/accounts/${account.accountId}/live-orders/${NO_ORDER}`, { signal: AbortSignal.timeout(5000) })
    // 실전 주문이 꺼진 서버에는 이 주소가 없다. 켜진 서버는 모르는 주문 번호를 403(FORBIDDEN)이나 409로 거절한다
    if (response.status === 404) return VIRTUAL
    const result = await readApiResponse(response)
    if (!result.ok && ((result.error.status === 403 && result.error.code === 'FORBIDDEN') || result.error.status === 409)) {
      return { mode: 'live', accountId: account.accountId }
    }
  } catch {
    return UNKNOWN
  }
  return UNKNOWN
}

/** 로그인하지 않았으면 가상 주문이다. 계좌를 다시 연결하면 번호가 바뀌므로 부를 때마다 다시 묻는다 */
export async function orderTarget(): Promise<OrderTarget> {
  const session = currentSession()
  if (session.status !== 'member') return VIRTUAL
  const { userId } = session.me
  const target = await probe()
  store.set({ userId, target })
  if (target.mode !== 'unknown') setOrderAccount(userId, target.mode === 'live' ? target.accountId : undefined)
  return target
}

/** 화면에 보일 주문 방식. 확인하는 중이면 null */
export function useOrderTarget(): OrderTarget | null {
  const session = useSession()
  const userId = session.status === 'member' ? session.me.userId : undefined
  const held = useSyncExternalStore(store.subscribe, store.get, store.get)
  useEffect(() => {
    if (userId !== undefined) void orderTarget()
  }, [userId])
  if (session.status === 'checking') return null
  if (userId === undefined) return VIRTUAL
  return held.userId === userId ? held.target : null
}

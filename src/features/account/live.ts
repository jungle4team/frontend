// 로그인한 사람의 실제 계좌를 읽는다(backend docs/accounts.md). 조회만 하고 아무것도 바꾸지 않는다
import { useEffect, useSyncExternalStore } from 'react'
import { readApiResponse, type ApiError, type ApiResult } from '../../shared/api/response'
import { createStore } from '../../shared/store'
import { kisErrorText, listAccounts } from '../auth/kisAccount'
import { refreshSession, useSession } from '../auth/session'
import { balance as sampleBalance } from './mock'
import type { Balance, Holding, TodayOrder } from './types'

export type LiveAccount =
  | { kind: 'loading' }
  | { kind: 'unlinked' }
  | { kind: 'failed'; text: string }
  /** orders가 null이면 오늘 주문만 불러오지 못했다 */
  | { kind: 'live'; balance: Balance; orders: TodayOrder[] | null }

/** sample은 서버나 로그인 기능이 없어 예시 값을 보여 주는 때 */
export type AccountData = { kind: 'sample' } | LiveAccount

export function accountErrorText(error: ApiError): string {
  if (error.status === 401 || error.code === 'CONSENT_REQUIRED') return kisErrorText(error)
  if (error.code === 'KIS_AUTH_FAILED') return '한국투자증권 인증에 실패했어요. 마이페이지에서 다시 연결해 주세요.'
  if (error.status === 404) return '이 서버에서는 계좌 조회를 쓸 수 없어요.'
  return '계좌를 불러오지 못했어요. 잠시 뒤에 다시 해 주세요.'
}

const failed = (error: ApiError): LiveAccount => ({ kind: 'failed', text: accountErrorText(error) })
const BROKEN: ApiError = { status: 502, code: 'BAD_RESPONSE', message: '' }
const SIGNED_OUT: ApiError = { status: 401, code: 'UNAUTHORIZED', message: '' }

async function get<T>(path: string): Promise<ApiResult<T>> {
  try {
    return await readApiResponse<T>(await fetch(path, { signal: AbortSignal.timeout(20_000) }))
  } catch {
    return { ok: false, error: { status: 0, code: 'NETWORK', message: '' } }
  }
}

/** 첫 번째 계좌의 잔고와 오늘 주문. 'signed-out'은 로그인이 끝난 것 */
export async function fetchAccount(): Promise<LiveAccount | 'signed-out'> {
  const list = await listAccounts()
  if (!list.ok) return list.error.status === 401 ? 'signed-out' : failed(list.error)
  const account = list.data?.[0]
  if (!account) return { kind: 'unlinked' }

  const path = `/api/accounts/${account.accountId}`
  const [balance, today] = await Promise.all([
    get<Balance>(`${path}/balance`),
    get<{ history: { orders: TodayOrder[] } }>(`${path}/orders/today`),
  ])
  if (!balance.ok) return balance.error.status === 401 ? 'signed-out' : failed(balance.error)
  if (!Array.isArray(balance.data?.holdings)) return failed(BROKEN)
  const orders = today.ok ? today.data?.history?.orders : undefined
  return { kind: 'live', balance: balance.data, orders: Array.isArray(orders) ? orders : null }
}

const SAMPLE: AccountData = { kind: 'sample' }
const LOADING: LiveAccount = { kind: 'loading' }
/** 화면을 오갈 때마다 한투를 부르지 않게 잠깐은 다시 읽지 않는다 */
const KEEP = 15_000

const held = createStore<{ userId?: number; data: LiveAccount; at: number }>(() => ({ data: LOADING, at: 0 }))
let running: number | undefined

async function loadAccount(userId: number, again = false) {
  if (running === userId) return
  const last = held.get()
  const same = last.userId === userId
  if (!again && same && last.data.kind === 'live' && Date.now() - last.at < KEEP) return
  running = userId
  // 다른 사람의 값은 바로 치운다
  if (!same || (again && last.data.kind !== 'live')) held.set({ userId, data: LOADING, at: 0 })
  const result = await fetchAccount()
  if (running !== userId) return
  running = undefined
  held.set({ userId, data: result === 'signed-out' ? failed(SIGNED_OUT) : result, at: Date.now() })
  if (result === 'signed-out') void refreshSession()
}

export function reloadAccount() {
  const { userId } = held.get()
  return userId === undefined ? Promise.resolve() : loadAccount(userId, true)
}

export function useAccount(): AccountData {
  const session = useSession()
  const userId = session.status === 'member' ? session.me.userId : undefined
  const last = useSyncExternalStore(held.subscribe, held.get)
  useEffect(() => {
    if (userId !== undefined) void loadAccount(userId)
  }, [userId])
  if (userId === undefined) return SAMPLE
  return last.userId === userId ? last.data : LOADING
}

const NO_HOLDINGS: Holding[] = []
let sampleHoldings: Holding[] | undefined

/** 화면에서 쓸 보유 종목. 실제 계좌를 아직 모르면 예시로 채우지 않고 비운다 */
export function holdingsOf(account: AccountData): Holding[] {
  if (account.kind === 'sample') return (sampleHoldings ??= sampleBalance().holdings)
  return account.kind === 'live' ? account.balance.holdings : NO_HOLDINGS
}

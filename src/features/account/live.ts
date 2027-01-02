// 로그인한 사람의 실제 계좌를 읽는다(backend docs/accounts.md). 조회만 하고 아무것도 바꾸지 않는다
import { useEffect, useSyncExternalStore } from 'react'
import { readApiResponse, type ApiError, type ApiResult } from '../../shared/api/response'
import { createStore } from '../../shared/store'
import { checkLogin } from '../auth/api'
import { kisErrorText, listAccounts } from '../auth/kisAccount'
import { refreshSession, useSession } from '../auth/session'
import { learnStocks } from '../stock/catalog'
import type { Balance, Holding, TodayOrder } from './types'

export type LiveAccount =
  | { kind: 'loading' }
  | { kind: 'unlinked' }
  | { kind: 'failed'; text: string }
  /** orders가 null이면 오늘 주문만 불러오지 못했다 */
  | { kind: 'live'; accountId: number; balance: Balance; orders: TodayOrder[] | null }

/** none은 서버에 닿지 못했거나 로그인하지 않아 계좌를 모르는 때 */
export type AccountData = { kind: 'none' } | LiveAccount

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
  // 둘 중 하나라도 401이면 로그인이 끝난 것이다. 다른 실패보다 먼저 본다
  if ((!balance.ok && balance.error.status === 401) || (!today.ok && today.error.status === 401)) return 'signed-out'
  if (!balance.ok) return failed(balance.error)
  if (!Array.isArray(balance.data?.holdings)) return failed(BROKEN)
  // 갖고 있는 종목은 목록에 없어도 이름을 보인다
  learnStocks(balance.data.holdings)
  const orders = today.ok ? today.data?.history?.orders : undefined
  return { kind: 'live', accountId: account.accountId, balance: balance.data, orders: Array.isArray(orders) ? orders : null }
}

const UNKNOWN: ApiError = { status: 0, code: 'NETWORK', message: '' }

/**
 * userId의 계좌. 다른 탭에서 계정을 바꾸면 쿠키는 새 사람 것이라, 읽기 앞뒤로 로그인 상태를 묻는다.
 * csrfToken은 로그인할 때마다 새로 만들어지므로(backend AccountSession) 앞뒤가 같아야 그 사이 세션이 그대로였던 것이다.
 * 도중에 A에서 B로 갔다가 A로 돌아와도 토큰이 달라져 한 번 더 읽는다.
 */
export async function fetchAccountOf(userId: number): Promise<LiveAccount | 'signed-out' | 'changed'> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const before = await checkLogin()
    // 누구 것인지 확인하지 못하는 값은 읽지도 보이지도 않는다
    if (before.status === 'offline') return failed(UNKNOWN)
    if (before.status !== 'member' || before.me.userId !== userId) return 'changed'
    const result = await fetchAccount()
    if (result === 'signed-out') return result
    const after = await checkLogin()
    if (after.status === 'offline') return failed(UNKNOWN)
    if (after.status !== 'member' || after.me.userId !== userId) return 'changed'
    if (after.me.csrfToken === before.me.csrfToken) return result
  }
  return 'changed'
}

const NONE: AccountData = { kind: 'none' }
const LOADING: LiveAccount = { kind: 'loading' }
/** 화면을 오갈 때마다 한투를 부르지 않게 잠깐은 다시 읽지 않는다 */
const KEEP = 15_000

const held = createStore<{ userId?: number; data: LiveAccount; at: number }>(() => ({ data: LOADING, at: 0 }))
let running: number | undefined
/** 읽는 동안 다시 읽어 달라는 말이 왔다 */
let behind = false

async function loadAccount(userId: number, again = false) {
  if (running === userId) {
    behind ||= again
    return
  }
  const last = held.get()
  const same = last.userId === userId
  if (!again && same && last.data.kind === 'live' && Date.now() - last.at < KEEP) return
  running = userId
  behind = false
  // 다른 사람의 값은 바로 치운다
  if (!same || (again && last.data.kind !== 'live')) held.set({ userId, data: LOADING, at: 0 })
  const result = await fetchAccountOf(userId)
  if (running !== userId) return
  running = undefined
  if (result === 'changed') {
    // 받은 값은 버리고 로그인 상태부터 맞춘다. 사람이 바뀌었으면 그 사람의 계좌를 새로 읽는다
    held.set({ userId, data: { kind: 'failed', text: '로그인 정보가 바뀌었어요. 다시 불러와 주세요.' }, at: 0 })
    void refreshSession()
    return
  }
  held.set({ userId, data: result === 'signed-out' ? failed(SIGNED_OUT) : result, at: Date.now() })
  if (result === 'signed-out') void refreshSession()
  else if (behind) void loadAccount(userId, true)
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
  if (userId === undefined) return NONE
  return last.userId === userId ? last.data : LOADING
}

const NO_HOLDINGS: Holding[] = []

/** 계좌를 볼 수 없을 때 적는 말. 볼 수 있으면 null */
export function accountNote(account: AccountData): string | null {
  if (account.kind === 'live') return null
  if (account.kind === 'failed') return account.text
  return { none: '서버에 연결되면 계좌가 보여요.', loading: '계좌를 불러오고 있어요.', unlinked: 'KIS API를 연결하면 보여요.' }[account.kind]
}

/** 화면에서 쓸 보유 종목. 계좌를 아직 모르면 비운다 */
export function holdingsOf(account: AccountData): Holding[] {
  return account.kind === 'live' ? account.balance.holdings : NO_HOLDINGS
}

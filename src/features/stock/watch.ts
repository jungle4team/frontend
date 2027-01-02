// 관심 종목과 최근 본 종목. 관심 종목은 백엔드에 회원마다 저장한다(backend docs/watchlists.md). 최근 본 종목은 이 브라우저에만 둔다.
// 예전에 브라우저에 저장했던 관심 종목은 말없이 서버로 올리지 않는다
import { useSyncExternalStore } from 'react'
import { readApiResponse, type ApiResult } from '../../shared/api/response'
import { createStore } from '../../shared/store'
import { currentSession } from '../auth/session'
import { isSymbol, listed } from './catalog'

export const toggled = (list: string[], symbol: string) => (list.includes(symbol) ? list.filter((item) => item !== symbol) : [symbol, ...list])

export const remembered = (list: string[], symbol: string, max = 8) => [symbol, ...list.filter((item) => item !== symbol)].slice(0, max)

export type Watched = {
  state: 'idle' | 'loading' | 'ready' | 'failed'
  symbols: string[]
  /** 넣거나 빼지 못한 까닭 */
  problem?: string
}

const NONE: Watched = { state: 'idle', symbols: [] }
const watched = createStore<Watched>(() => NONE)
export const useWatched = () => useSyncExternalStore(watched.subscribe, watched.get, watched.get)
export const watchList = { get: () => watched.get().symbols, ready: () => watched.get().state === 'ready' }

type Row = { stockId: number; symbol: string; active: boolean }

async function call<T>(path: string, method: 'GET' | 'PUT' | 'DELETE' = 'GET', token = ''): Promise<ApiResult<T>> {
  try {
    return await readApiResponse<T>(
      await fetch(path, { method, headers: method === 'GET' ? undefined : { 'X-CSRF-TOKEN': token }, signal: AbortSignal.timeout(20_000) }),
    )
  } catch {
    return { ok: false, error: { status: 0, code: 'NETWORK', message: '' } }
  }
}

async function read(): Promise<string[] | null> {
  const result = await call<Row[]>('/api/watchlists')
  return result.ok && Array.isArray(result.data) ? result.data.filter((row) => row.active && isSymbol(row.symbol)).map((row) => row.symbol) : null
}

// 로그인 세션별로 쓰기를 직렬화한다. 계정이 바뀌면 이전 대기열은 다음 요청을 시작할 수 없다.
type Scope = { owner: number; token: string; tail: Promise<void>; revision: number; confirmed: string[]; problem?: string }
let active: Scope | undefined

function current(scope: Scope) {
  const session = currentSession()
  return active === scope && session.status === 'member' && session.me.userId === scope.owner && session.me.csrfToken === scope.token
}

export async function syncWatch(userId: number | undefined) {
  const session = currentSession()
  if (recentOwner !== userId) {
    recentOwner = userId
    recent.set(readRecent(userId))
  }
  if (userId === undefined || session.status !== 'member' || session.me.userId !== userId) {
    active = undefined
    return watched.set(NONE)
  }
  if (active && current(active) && watched.get().state !== 'failed') return
  const scope: Scope = { owner: userId, token: session.me.csrfToken, tail: Promise.resolve(), revision: 0, confirmed: [] }
  active = scope
  watched.set({ state: 'loading', symbols: [] })
  const symbols = await read()
  if (!current(scope)) return
  scope.confirmed = symbols ?? []
  watched.set(symbols ? { state: 'ready', symbols } : { state: 'failed', symbols: [] })
}

/** 화면에는 새 목록을 바로 그린다. 별을 다시 누르면 처음 변경이 끝난 뒤 순서대로 반영한다. */
export async function changeWatch(next: string[]) {
  const now = watched.get()
  const scope = active
  if (!scope || !current(scope)) return
  if (now.state !== 'ready') return watched.set({ ...now, problem: '관심 종목을 아직 불러오지 못했어요.' })
  const moved = [
    ...next.filter((symbol) => !now.symbols.includes(symbol)).map((symbol) => ({ symbol, method: 'PUT' as const })),
    ...now.symbols.filter((symbol) => !next.includes(symbol)).map((symbol) => ({ symbol, method: 'DELETE' as const })),
  ]
  if (!moved.length) return
  const revision = ++scope.revision
  scope.tail = scope.tail.then(async () => {
    for (const { symbol, method } of moved) {
      if (!current(scope)) return
      const id = listed(symbol)?.id
      const result = id === undefined ? undefined : await call(`/api/watchlists/${id}`, method, scope.token)
      if (!result?.ok) scope.problem = result ? '관심 종목을 저장하지 못했어요. 잠시 뒤에 다시 해 주세요.' : '종목 목록에 없어서 관심 종목에 넣을 수 없어요.'
    }
    if (!current(scope) || revision !== scope.revision) return
    const symbols = await read()
    if (!current(scope) || revision !== scope.revision) return
    if (symbols) scope.confirmed = symbols
    const problem = scope.problem ?? (symbols ? undefined : '관심 종목을 다시 불러오지 못했어요.')
    scope.problem = undefined
    watched.set({ state: 'ready', symbols: scope.confirmed, ...(problem && { problem }) })
  })
  watched.set({ state: 'ready', symbols: [...next] })
  return scope.tail
}

export const toggleWatch = (symbol: string) => changeWatch(toggled(watchList.get(), symbol))

let recentOwner: number | undefined
const recentKey = (owner: number) => 'jay.recent.' + owner

function readRecent(owner: number | undefined): string[] {
  if (owner === undefined) return []
  try {
    const value: unknown = JSON.parse(localStorage.getItem(recentKey(owner)) ?? 'null')
    return Array.isArray(value) ? value.filter(isSymbol).slice(0, 8) : []
  } catch {
    return []
  }
}

const recent = createStore<string[]>(() => [])
export const useRecent = () => useSyncExternalStore(recent.subscribe, recent.get, recent.get)
export function rememberRecent(symbol: string) {
  if (recentOwner === undefined || !active || !current(active)) return
  const next = remembered(recent.get(), symbol)
  recent.set(next)
  try {
    localStorage.setItem(recentKey(recentOwner), JSON.stringify(next))
  } catch {
    // 저장을 못 해도 이번 화면에서는 그대로 쓴다
  }
}

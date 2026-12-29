// 관심 종목과 최근 본 종목. 관심 종목은 백엔드에 회원마다 저장한다(backend docs/watchlists.md). 최근 본 종목은 이 브라우저에만 둔다.
// 예전에 브라우저에 저장했던 관심 종목은 말없이 서버로 올리지 않는다
import { useSyncExternalStore } from 'react'
import { readApiResponse, type ApiResult } from '../../shared/api/response'
import { createStore } from '../../shared/store'
import { currentSession } from '../auth/session'
import { isSymbol, listed } from './catalog'

export const toggled = (list: string[], symbol: string) =>
  list.includes(symbol) ? list.filter((item) => item !== symbol) : [symbol, ...list]

export const remembered = (list: string[], symbol: string, max = 8) =>
  [symbol, ...list.filter((item) => item !== symbol)].slice(0, max)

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

async function call<T>(path: string, method: 'GET' | 'PUT' | 'DELETE' = 'GET'): Promise<ApiResult<T>> {
  const session = currentSession()
  const token = session.status === 'member' ? session.me.csrfToken : ''
  try {
    return await readApiResponse<T>(await fetch(path, { method, headers: method === 'GET' ? undefined : { 'X-CSRF-TOKEN': token }, signal: AbortSignal.timeout(20_000) }))
  } catch {
    return { ok: false, error: { status: 0, code: 'NETWORK', message: '' } }
  }
}

async function read(): Promise<string[] | null> {
  const result = await call<Row[]>('/api/watchlists')
  return result.ok && Array.isArray(result.data) ? result.data.filter((row) => row.active && isSymbol(row.symbol)).map((row) => row.symbol) : null
}

/** 로그인한 사람. 바뀌면 앞 사람의 목록과 늦게 온 답을 버린다 */
let owner: number | undefined
let turn = 0

export async function syncWatch(userId: number | undefined) {
  if (userId === owner && watched.get().state !== 'failed') return
  owner = userId
  const mine = ++turn
  if (userId === undefined) return watched.set(NONE)
  watched.set({ state: 'loading', symbols: [] })
  const symbols = await read()
  if (mine === turn) watched.set(symbols ? { state: 'ready', symbols } : { state: 'failed', symbols: [] })
}

/** 목록을 next로 바꾼다. 넣고 뺀 것만 서버에 보내고, 끝나면 서버의 목록으로 맞춘다. 못 했으면 까닭을 남긴다 */
export async function changeWatch(next: string[]) {
  const now = watched.get()
  if (now.state !== 'ready') return watched.set({ ...now, problem: owner === undefined ? '로그인하면 관심 종목을 쓸 수 있어요.' : '관심 종목을 아직 불러오지 못했어요.' })
  const moved = [...next.filter((symbol) => !now.symbols.includes(symbol)).map((symbol) => ({ symbol, method: 'PUT' as const })), ...now.symbols.filter((symbol) => !next.includes(symbol)).map((symbol) => ({ symbol, method: 'DELETE' as const }))]
  if (!moved.length) return
  const mine = ++turn
  watched.set({ state: 'ready', symbols: next })
  let problem: string | undefined
  for (const { symbol, method } of moved) {
    const id = listed(symbol)?.id
    const result = id === undefined ? undefined : await call(`/api/watchlists/${id}`, method)
    if (!result?.ok) problem = result ? '관심 종목을 저장하지 못했어요. 잠시 뒤에 다시 해 주세요.' : '종목 목록에 없어서 관심 종목에 넣을 수 없어요.'
  }
  const symbols = await read()
  // 그사이 또 눌렀거나 사람이 바뀌었으면 이 결과로 덮지 않는다
  if (mine === turn) watched.set({ state: 'ready', symbols: symbols ?? now.symbols, ...((problem || !symbols) && { problem: problem ?? '관심 종목을 다시 불러오지 못했어요.' }) })
}

export const toggleWatch = (symbol: string) => changeWatch(toggled(watchList.get(), symbol))

const RECENT = 'jay.recent'

function readRecent(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(RECENT) ?? 'null')
    return Array.isArray(value) ? value.filter(isSymbol) : []
  } catch {
    return []
  }
}

const recent = createStore<string[]>(readRecent)
export const useRecent = () => useSyncExternalStore(recent.subscribe, recent.get, recent.get)
export function rememberRecent(symbol: string) {
  const next = remembered(recent.get(), symbol)
  recent.set(next)
  try {
    localStorage.setItem(RECENT, JSON.stringify(next))
  } catch {
    // 저장을 못 해도 이번 화면에서는 그대로 쓴다
  }
}

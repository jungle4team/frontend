import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setCatalog } from './catalog'
import { STOCKS } from './testData'
import { changeWatch, remembered, syncWatch, toggled, toggleWatch, watchList } from './watch'

const session = vi.hoisted(() => ({ now: { status: 'member', me: { userId: 1, csrfToken: 'token-1' } } as object }))
vi.mock('../auth/session', () => ({ currentSession: () => session.now }))

const idOf = (symbol: string) => STOCKS.find((stock) => stock.symbol === symbol)!.id

/** 서버의 관심 종목 흉내. 최근에 넣은 것이 앞이다 */
function server(symbols: string[]) {
  const list = symbols.map(idOf)
  const calls: string[] = []
  const state = { refuse: false, wait: undefined as Promise<void> | undefined, writing: undefined as Promise<void> | undefined }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET'
      if (method === 'GET') {
        const rows = list.map((stockId) => ({ stockId, symbol: STOCKS.find((stock) => stock.id === stockId)!.symbol, active: true }))
        await state.wait
        return new Response(JSON.stringify({ data: rows }))
      }
      calls.push(`${method} ${url} ${(init.headers as Record<string, string>)['X-CSRF-TOKEN']}`)
      await state.writing
      if (state.refuse) return new Response(JSON.stringify({ status: 503, code: 'SERVICE_UNAVAILABLE', message: '' }), { status: 503 })
      const id = Number(url.split('/').pop())
      const at = list.indexOf(id)
      if (method === 'DELETE' && at >= 0) list.splice(at, 1)
      if (method === 'PUT' && at < 0) list.unshift(id)
      return new Response(null, { status: 204 })
    }),
  )
  return { calls, state }
}

beforeEach(() => {
  session.now = { status: 'member', me: { userId: 1, csrfToken: 'token-1' } }
  setCatalog(STOCKS)
})
afterEach(async () => {
  await syncWatch(undefined)
  vi.unstubAllGlobals()
})

it('관심 종목은 누를 때마다 앞에 넣고 뺀다', () => {
  expect(toggled(['005930'], '000660')).toEqual(['000660', '005930'])
  expect(toggled(['005930', '000660'], '005930')).toEqual(['000660'])
})

it('최근 본 종목은 새것이 앞이고 겹치지 않으며 정한 수를 넘지 않는다', () => {
  expect(remembered(['005930', '000660'], '000660')).toEqual(['000660', '005930'])
  expect(remembered(['1', '2', '3'], '4', 3)).toEqual(['4', '1', '2'])
})

describe('서버에 저장하는 관심 종목', () => {
  it('로그인한 사람의 목록을 받고, 넣고 뺀 것만 토큰과 함께 보낸다', async () => {
    const { calls } = server(['005930', '000660'])
    await syncWatch(1)
    expect(watchList.get()).toEqual(['005930', '000660'])
    await changeWatch(['010140', '005930'])
    expect(watchList.get()).toEqual(['010140', '005930'])
    expect(calls).toEqual([`PUT /api/watchlists/${idOf('010140')} token-1`, `DELETE /api/watchlists/${idOf('000660')} token-1`])
  })

  it('저장하지 못하면 서버의 목록으로 되돌린다', async () => {
    const { state } = server(['005930'])
    await syncWatch(1)
    state.refuse = true
    await toggleWatch('000660')
    expect(watchList.get()).toEqual(['005930'])
  })

  it('종목 목록에 없는 종목은 보내지 않는다', async () => {
    const { calls } = server(['005930'])
    await syncWatch(1)
    await toggleWatch('999999')
    expect(calls).toEqual([])
    expect(watchList.get()).toEqual(['005930'])
  })

  for (const adding of [true, false]) {
    it((adding ? '일괄 추가' : '일괄 삭제') + ' 중 회원이 바뀌면 남은 요청과 재조회를 중단한다', async () => {
      const codes = ['005930', '000660']
      const { state, calls } = server(adding ? [] : codes)
      await syncWatch(1)
      let release = () => {}
      state.writing = new Promise<void>((resolve) => {
        release = resolve
      })
      const saved = changeWatch(adding ? codes : [])
      await Promise.resolve()
      expect(calls).toHaveLength(1)
      session.now = { status: 'member', me: { userId: 2, csrfToken: 'token-2' } }
      const other = server(['010140'])
      await syncWatch(2)
      release()
      await saved
      expect(other.calls).toEqual([])
      expect(fetch).toHaveBeenCalledTimes(1)
      expect(watchList.get()).toEqual(['010140'])
    })
  }

  it('같은 별을 다시 누르면 먼저 넣고 나서 빼고 최종 결과를 조회한다', async () => {
    const { state, calls } = server([])
    await syncWatch(1)
    let release = () => {}
    state.writing = new Promise<void>((resolve) => {
      release = resolve
    })
    const first = toggleWatch('005930')
    await Promise.resolve()
    const second = toggleWatch('005930')
    expect(watchList.get()).toEqual([])
    expect(calls).toHaveLength(1)
    release()
    await Promise.all([first, second])
    expect(calls.map((c) => c.split(' ')[0])).toEqual(['PUT', 'DELETE'])
    expect(watchList.get()).toEqual([])
    expect(fetch).toHaveBeenCalledTimes(4)
  })

  it('로그아웃하면 비우고, 늦게 온 앞 사람의 목록을 쓰지 않는다', async () => {
    const { state } = server(['005930'])
    let release = () => {}
    state.wait = new Promise<void>((resolve) => (release = resolve))
    const first = syncWatch(1)
    await syncWatch(undefined)
    release()
    await first
    expect(watchList.get()).toEqual([])
    await toggleWatch('000660')
    expect(watchList.get()).toEqual([])
  })
})

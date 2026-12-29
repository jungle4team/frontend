import { afterEach, describe, expect, it, vi } from 'vitest'
import { forgetCapacity, liveCapacity } from './live'
import { askedPrice, maxQuantity, orderProblem } from './rules'

vi.mock('../auth/session', () => ({ currentSession: () => ({ status: 'guest' }), refreshSession: vi.fn() }))

const answer = (limitReference?: object) => {
  const urls: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      urls.push(url)
      return new Response(JSON.stringify({ data: { buyableAmountKrw: 50_000, buyableQuantity: 0, sellableQuantity: 3, limitReference } }))
    }),
  )
  return urls
}

afterEach(() => {
  forgetCapacity()
  vi.unstubAllGlobals()
})

describe('지정가 주문 가능량', () => {
  it('지정가를 보내 그 가격의 참고값을 쓴다', async () => {
    const urls = answer({ limitPriceKrw: 70_000, buyableAmountKrw: 800_000, buyableQuantity: 11 })
    const capacity = await liveCapacity(7, '005930', 70_000)
    expect(urls).toEqual(['/api/accounts/7/order-capacity?symbol=005930&limitPriceKrw=70000'])
    expect(capacity).toEqual({ cash: 800_000, quantity: 11, sellableQuantity: 3, reference: true, at: 70_000 })
    expect(maxQuantity('BUY', 70_000, capacity)).toBe(11)
  })

  it('가격이 비었거나 호가 단위에 맞지 않으면 가격 없이 묻는다', async () => {
    const urls = answer(null as unknown as object)
    expect([askedPrice(0), askedPrice(72_450), askedPrice(72_400)]).toEqual([0, 0, 72_400])
    expect((await liveCapacity(7, '005930', 72_450))?.at).toBe(0)
    expect(urls).toEqual(['/api/accounts/7/order-capacity?symbol=005930'])
  })

  it('다른 가격의 참고값은 쓰지 않는다', async () => {
    answer({ limitPriceKrw: 71_000, buyableAmountKrw: 800_000, buyableQuantity: 11 })
    expect(await liveCapacity(7, '005930', 70_000)).toMatchObject({ cash: 50_000, quantity: undefined })
  })

  it('실전의 참고값으로는 매수를 막지 않고, 팔 수량은 막는다', async () => {
    answer()
    const capacity = await liveCapacity(7, '005930', 70_000)
    expect(orderProblem('BUY', 70_000, 1, capacity)).toBeNull()
    expect(orderProblem('SELL', 70_000, 4, capacity)).toBe('팔 수 있는 수량은 3주예요.')
    // 가상 주문의 잔고는 지금처럼 막는다
    expect(orderProblem('BUY', 70_000, 1, { cash: 50_000, sellableQuantity: 3 })).toBe('쓸 수 있는 돈이 모자라요.')
  })
})

// 비중 조정에서 만든 주문 초안. 주문이 아니고 이 브라우저에만 둔다.
// 사람이 '주문 칸에 담기'를 누르고, 주문 칸의 확인 창에서 직접 넣어야 주문이 된다
import type { Side } from '../order/types'
import { asRecord, createStore } from './store'

export type Plan = {
  id: string
  symbol: string
  side: Side
  quantity: number
  /** 만들 때의 가격 */
  price: number
}

const LIMIT = 30
const whole = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0

export function parsePlans(saved: unknown): Plan[] {
  if (!Array.isArray(saved)) return []
  return saved
    .flatMap((item): Plan[] => {
      const { id, symbol, side, quantity, price } = asRecord(item)
      if (typeof id !== 'string' || typeof symbol !== 'string' || (side !== 'BUY' && side !== 'SELL') || !whole(quantity) || !whole(price)) return []
      return [{ id, symbol, side, quantity, price }]
    })
    .slice(-LIMIT)
}

const store = createStore('jay.plans', parsePlans)

export const usePlans = store.use
export const plans = store.get

/** 늘린 수량은 매수, 줄인 수량은 매도 초안이 된다. 만든 개수를 돌려준다 */
export function addPlans(changes: { symbol: string; delta: number; price: number }[]): number {
  const made = changes
    .filter((change) => change.delta !== 0)
    .map((change): Plan => ({
      id: crypto.randomUUID(),
      symbol: change.symbol,
      side: change.delta > 0 ? 'BUY' : 'SELL',
      quantity: Math.abs(change.delta),
      price: change.price,
    }))
  if (made.length) store.set(parsePlans([...store.get(), ...made]))
  return made.length
}

export const removePlan = (id: string) => store.set(store.get().filter((plan) => plan.id !== id))

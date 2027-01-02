import { formatNumber, tickSize } from '../../shared/format'
import type { Capacity, Side } from './types'

/** 입력 칸의 글을 원·주 단위 정수로 읽는다. 소수점 아래는 버려서 값이 커지지 않게 한다 */
export const parseAmount = (text: string) => Number(text.split('.')[0].replace(/\D/g, ''))

/** 1원은 빈칸을 잘못 채운 값으로 보고 서버가 받지 않는다(backend docs/krx-live-frontend.md) */
export const MIN_PRICE = 2

/** 호가 단위에 맞춰 한 칸 올리거나 내린다 */
export function stepPrice(price: number, direction: 1 | -1): number {
  if (!(price >= MIN_PRICE)) return MIN_PRICE
  if (direction > 0) {
    const tick = tickSize(price)
    return (Math.floor(price / tick) + 1) * tick
  }
  const tick = tickSize(Math.max(price - 1, 1))
  return Math.max((Math.ceil(price / tick) - 1) * tick, MIN_PRICE)
}

/** 지정가 참고값을 물을 수 있는 가격. 비었거나 1원이거나 호가 단위에 맞지 않으면 0 */
export const askedPrice = (price: number) => (price >= MIN_PRICE && price % tickSize(price) === 0 ? price : 0)

/** capacity가 null이면 주문 가능 금액을 모른다 */
export function maxQuantity(side: Side, price: number, capacity: Capacity | null): number {
  if (!capacity) return 0
  if (side === 'SELL') return capacity.sellableQuantity
  return price > 0 ? (capacity.quantity ?? Math.floor(capacity.cash / price)) : 0
}

/** 주문할 수 없는 까닭. 문제가 없으면 null */
export function orderProblem(side: Side, price: number, quantity: number, capacity: Capacity | null): string | null {
  if (!Number.isInteger(price) || price <= 0) return '가격을 넣어 주세요.'
  if (price < MIN_PRICE) return '1원으로는 주문할 수 없어요. 가격을 다시 넣어 주세요.'
  const tick = tickSize(price)
  if (price % tick !== 0) return `이 가격대는 ${formatNumber(tick)}원 단위로 주문해요.`
  if (!Number.isInteger(quantity) || quantity < 1) return '수량을 1주 이상 넣어 주세요.'
  if (!capacity) return null
  // 매수 금액은 참고값(시장가 기준일 수 있다)이라 지정가 주문을 막거나 고치지 않고 서버가 가린다
  if (side === 'SELL' && quantity > capacity.sellableQuantity) {
    return `팔 수 있는 수량은 ${formatNumber(capacity.sellableQuantity)}주예요.`
  }
  return null
}

export const SIDE_LABEL: Record<Side, string> = { BUY: '매수', SELL: '매도' }

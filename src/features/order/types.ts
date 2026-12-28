// 이름은 백엔드 가상 주문 API(backend docs/virtual-order-api.md)를 따른다
export type Side = 'BUY' | 'SELL'

/** 주문 칸에 처음 값으로 채울 것. 채우기만 하고 보내는 것은 사람이 한다 */
export type OrderFill = {
  symbol: string
  side: Side
  /** 0이면 비워 둔다 */
  quantity: number
  /** 없으면 지금 값 */
  price?: number
  by?: 'chat'
}

export type OrderState =
  | 'DRAFT'
  | 'SUBMITTING'
  | 'UNKNOWN'
  | 'OPEN'
  | 'PARTIALLY_FILLED'
  | 'FILLED'
  | 'CANCELED'
  | 'REJECTED'

export type Rejection = 'INSUFFICIENT_CASH' | 'INSUFFICIENT_QUANTITY' | 'MARKET_CLOSED' | 'INVALID_ORDER'

/** 지정가 주문 조건. 같은 clientOrderId는 같은 주문이다 */
export type Terms = {
  clientOrderId: string
  symbol: string
  side: Side
  limitPrice: number
  quantity: number
}

export type OrderView = {
  id: string
  terms: Terms
  expiresAt: string
  state: OrderState
  cancelPending: boolean
  filledQuantity: number
  remainingQuantity: number
  rejection: Rejection | null
}

/** 주문 전에 미리 보는 잔고. 최종 확인은 서버가 한다 */
export type Capacity = { cash: number; sellableQuantity: number }

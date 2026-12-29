// 이름은 백엔드 가상 주문 API(backend docs/virtual-order-api.md)를 따른다
export type Side = 'BUY' | 'SELL'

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
  /** 실전 주문이면 서버가 만든 확인 내용. 없으면 가상 주문이다 */
  live?: LiveReview
}

/** 실전 주문 API의 review(backend LiveOrderController). 확인할 때 받은 그대로 돌려보낸다 */
export type LiveReview = {
  id: string
  accountId: number
  terms: {
    clientOrderId: string
    tradingDay: string
    kind: 'LIMIT' | 'CANCEL'
    symbol: string
    side: Side
    quantity: number
    limitPrice: number | null
    originalClientOrderId: string | null
  }
  riskPrice: number
  expiresAt: string
  estimatedPrice: number | null
  expectedAmount: number | null
  projectedWeightPercent: number | null
}

/** 주문 전에 미리 보는 잔고. 최종 확인은 서버가 한다 */
export type Capacity = {
  cash: number
  sellableQuantity: number
  /** 그 지정가로 살 수 있다고 서버가 알려 준 참고 수량 */
  quantity?: number
  /** 참고로만 쓰는 값. 매수는 이 값으로 막지 않는다 */
  reference?: true
  /** 참고값을 물은 지정가. 0은 가격 없이 물은 것 */
  at?: number
}

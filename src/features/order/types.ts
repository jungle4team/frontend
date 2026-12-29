// 이름은 백엔드 주문 API(backend docs/krx-live-frontend.md)를 따른다
export type Side = 'BUY' | 'SELL'
/** 주문을 보낼 거래소. 통합 시세(INTEGRATED)로는 주문하지 못한다 */
export type OrderVenue = 'KRX' | 'NXT'

export type OrderState =
  | 'DRAFT'
  | 'SUBMITTING'
  | 'UNKNOWN'
  | 'OPEN'
  | 'PARTIALLY_FILLED'
  | 'FILLED'
  | 'CANCELED'
  | 'REJECTED'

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
  /** 서버가 만든 확인 내용. 보낼 때 그대로 돌려보낸다 */
  live: LiveReview
}

/** 실전 주문 API의 review(backend LiveOrderController). 확인할 때 받은 그대로 돌려보낸다 */
export type LiveReview = {
  id: string
  accountId: number
  terms: {
    clientOrderId: string
    tradingDay: string
    kind: 'LIMIT' | 'CANCEL'
    /** 거래소를 돌려주지 않는 서버는 KRX만 받는다. venueOf로 읽는다 */
    venue?: OrderVenue
    symbol: string
    side: Side
    quantity: number
    limitPrice: number | null
    originalClientOrderId: string | null
    /** 취소할 원주문의 한투 주문번호. 앞의 0까지 그대로다. 새 주문에는 없다 */
    originalOrderNo?: string | null
  }
  riskPrice: number
  expiresAt: string
  estimatedPrice: number | null
  expectedAmount: number | null
  projectedWeightPercent: number | null
}

export const venueOf = (review: LiveReview): OrderVenue => review.terms.venue ?? 'KRX'

/** 주문 전에 미리 보는 서버의 참고값. 매수는 이 값으로 막지 않고 서버가 가린다 */
export type Capacity = {
  cash: number
  sellableQuantity: number
  /** 그 지정가로 살 수 있다고 서버가 알려 준 참고 수량 */
  quantity?: number
  /** 참고값을 물은 지정가. 0은 가격 없이 물은 것 */
  at: number
}

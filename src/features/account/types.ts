// 백엔드 계좌 조회 응답(backend docs/accounts.md)과 같은 모양

export type Holding = {
  symbol: string
  name: string
  quantity: number
  averagePriceKrw: number
  currentPriceKrw: number
  dayChangePct: number
  evaluationPnlKrw: number
  returnPct: number
  evaluationAmountKrw: number
  /** 총자산 대비 비중(%). 총자산이 0 이하면 null */
  weightPct: number | null
}

export type Balance = {
  fetchedAt: string
  depositKrw: number
  d2EstimatedDepositKrw: number
  totalAssetsKrw: number
  holdingsValueKrw: number
  evaluationPnlKrw: number
  holdings: Holding[]
}

export type OrderStatus = 'PENDING' | 'PARTIALLY_FILLED' | 'FILLED' | 'CANCELLED' | 'REJECTED' | 'UNKNOWN'

export type TodayOrder = {
  orderNo: string
  originalOrderNo: string | null
  orderRole: 'ORIGINAL' | 'AMEND_OR_CANCEL'
  orderedAt: string
  symbol: string
  name: string | null
  /** null은 거래소를 확인하지 못한 주문이고, 이 필드를 주지 않는 서버도 있다 */
  venue?: 'KRX' | 'NXT' | null
  side: 'BUY' | 'SELL'
  orderType: string | null
  status: OrderStatus
  orderPriceKrw: number
  quantity: number
  filledQuantity: number
  remainingQuantity: number
  cancelledQuantity: number
  rejectedQuantity: number
  filledAmountKrw: number
  unfilledAmountKrw: number | null
}

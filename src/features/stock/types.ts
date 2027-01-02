/** 이름은 백엔드 종목 검색 응답(backend docs/stocks.md)을 따른다 */
export type Stock = {
  symbol: string
  name: string
  market: 'KOSPI' | 'KOSDAQ'
}

/** 목록과 종목 머리에 쓰는 시세. 등락은 전일 종가와 견준다 */
export type StockPrice = Stock & {
  price: number
  prevClose: number
}

export type Level = { price: number; quantity: number }

/** 이름은 백엔드 OrderBook 모델을 따른다. asks와 bids는 가장 좋은 값부터 10단계 */
export type OrderBook = {
  symbol: string
  time: string
  asks: Level[]
  bids: Level[]
  totalAskQuantity: number
  totalBidQuantity: number
}

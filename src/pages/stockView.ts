// 상세 창에서 보던 종목과 봉 주기. 창을 닫았다 열어도 남고,
// 홈이나 내 계좌에서 종목을 골라 창을 열 때도 여기에 적는다
import { STOCKS } from '../features/stock/mock'
import { createStore } from '../shared/store'

export type StockView = { symbol: string; frame: 'day' | 'week' | 'month' }

/** 주문 초안에서 '주문 칸에 담기'를 누르면, 다음에 여는 상세 창의 주문 칸에 처음 값으로 한 번 채운다. 보내는 것은 사람이 한다 */
export type OrderFill = { symbol: string; side: 'BUY' | 'SELL'; quantity: number }

let filled: OrderFill | undefined

export const orderFill = () => filled

export function setOrderFill(next: OrderFill | undefined) {
  filled = next
}

const remembered = createStore<StockView>(() => ({ symbol: STOCKS[0].symbol, frame: 'day' }))

export const stockView = remembered.get
export const subscribeStockView = remembered.subscribe

export function rememberStockView(next: Partial<StockView>) {
  remembered.set({ ...remembered.get(), ...next })
}

export const canShowStock = (symbol: string) => STOCKS.some((stock) => stock.symbol === symbol)

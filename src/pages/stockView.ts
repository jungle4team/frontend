// 상세 창에서 보던 종목과 봉 주기. 창을 닫았다 열어도 남고,
// 홈이나 내 계좌에서 종목을 골라 창을 열 때도 여기에 적는다
import type { OrderFill } from '../features/order/types'
import { STOCKS } from '../features/stock/mock'
import { createStore } from '../shared/store'

export type StockView = { symbol: string; frame: 'day' | 'week' | 'month' }

// 주문 초안의 '주문 칸에 담기'나 대화창이 채울 값. 상세 창이 한 번 가져가 주문 칸의 처음 값으로 쓴다.
// id는 같은 값을 다시 담아도 새로 채우게 한다
const fills = createStore<(OrderFill & { id: number }) | undefined>(() => undefined)
let fillCount = 0

export const orderFill = fills.get
export const subscribeOrderFill = fills.subscribe

export function setOrderFill(next: OrderFill | undefined) {
  fills.set(next && { ...next, id: ++fillCount })
}

const remembered = createStore<StockView>(() => ({ symbol: STOCKS[0].symbol, frame: 'day' }))

export const stockView = remembered.get
export const subscribeStockView = remembered.subscribe

export function rememberStockView(next: Partial<StockView>) {
  remembered.set({ ...remembered.get(), ...next })
}

export const canShowStock = (symbol: string) => STOCKS.some((stock) => stock.symbol === symbol)

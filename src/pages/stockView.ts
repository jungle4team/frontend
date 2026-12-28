// 상세 창에서 보던 종목과 봉 주기. 창을 닫았다 열어도 남고,
// 홈이나 내 계좌에서 종목을 골라 창을 열 때도 여기에 적는다
import type { Selection, Venue } from '../features/market/types'
import type { MinuteFrame } from '../features/market/view'
import type { OrderFill } from '../features/order/types'
import { STOCKS } from '../features/stock/mock'
import { createStore } from '../shared/store'

export type StockView = {
  symbol: string
  /** 안 골랐으면 실시간일 때 1분, 아니면 일 */
  frame?: MinuteFrame | 'day' | 'week' | 'month'
  venue: Venue
  /** 두 종목 보기의 오른쪽 칸. 있으면 두 종목 보기다 */
  pair?: Selection & { frame?: MinuteFrame }
}

// 주문 초안의 '주문 칸에 담기'나 대화창이 채울 값. 상세 창이 한 번 가져가 주문 칸의 처음 값으로 쓴다.
// id는 같은 값을 다시 담아도 새로 채우게 한다
const fills = createStore<(OrderFill & { id: number }) | undefined>(() => undefined)
let fillCount = 0

export const orderFill = fills.get
export const subscribeOrderFill = fills.subscribe

export function setOrderFill(next: OrderFill | undefined) {
  // 주문 칸은 한 종목 보기에만 있다. 담아 올 때는 두 종목 보기를 푼다
  if (next) rememberStockView({ pair: undefined })
  fills.set(next && { ...next, id: ++fillCount })
}

const remembered = createStore<StockView>(() => ({ symbol: STOCKS[0].symbol, venue: 'KRX' }))

export const stockView = remembered.get
export const subscribeStockView = remembered.subscribe

/** 상세 창이 지금 실제로 보여 주는 봉 주기. 안 골랐을 때의 값은 시세가 오는지에 달려 창만 안다. 창이 없으면 undefined */
let shown: StockView['frame']

export const shownFrame = () => shown

export function showFrame(frame: StockView['frame']) {
  shown = frame
}

export function rememberStockView(next: Partial<StockView>) {
  remembered.set({ ...remembered.get(), ...next })
}

export const canShowStock = (symbol: string) => STOCKS.some((stock) => stock.symbol === symbol)

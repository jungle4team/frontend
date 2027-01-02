// 상세 창에서 보던 종목과 봉 주기. 창을 닫았다 열어도 남고,
// 홈이나 내 계좌에서 종목을 골라 창을 열 때도 여기에 적는다
import { isIntraday } from '../features/chart/frames'
import type { Selection, Venue } from '../features/market/types'
import type { MinuteFrame } from '../features/market/view'
import { isSymbol } from '../features/stock/catalog'
import { createStore } from '../shared/store'

export type StockView = {
  symbol: string
  /** 안 골랐으면 실시간일 때 1분, 아니면 일 */
  frame?: MinuteFrame | 'day' | 'week' | 'month'
  venue: Venue
  /** 두 종목 보기의 오른쪽 칸. 있으면 두 종목 보기다 */
  pair?: Selection & { frame?: MinuteFrame }
}

/** 주문 초안의 '주문 칸에 담기'나 AI 요청이 상세 창의 주문 칸에 처음 값으로 한 번 채운다. 보내는 것은 사람이 한다 */
export type OrderFill = { symbol: string; side: 'BUY' | 'SELL'; quantity: number; limitPrice?: number }

/** 담을 때 보던 거래소를 함께 적는다. 거래소를 바꾸면 담은 값을 버린다 */
let filled: (OrderFill & { venue: Venue }) | undefined
const fillListeners = new Set<() => void>()

/** 상세 창이 이미 열려 있을 때 새로 담은 값을 받는다 */
export function subscribeOrderFill(listener: () => void) {
  fillListeners.add(listener)
  return () => {
    fillListeners.delete(listener)
  }
}

export const orderFill = () => filled

export function setOrderFill(next: OrderFill | undefined) {
  filled = next && { ...next, venue: remembered.get().venue }
  // 주문 칸은 한 종목 보기에만 있다. 담아 올 때는 두 종목 보기를 푼다
  if (next) rememberStockView({ pair: undefined })
  fillListeners.forEach((listener) => listener())
}

/** 처음 여는 종목. 홈에서 고르면 바뀐다 */
const remembered = createStore<StockView>(() => ({ symbol: '005930', venue: 'KRX' }))

export const stockView = remembered.get
export const subscribeStockView = remembered.subscribe

/** 상세 창이 지금 실제로 보여 주는 봉 주기. 안 골랐을 때의 값은 시세가 오는지에 달려 창만 안다. 창이 없으면 undefined */
let shown: StockView['frame']
let paired = false

export const shownFrame = () => shown
export const isPairShown = () => paired

export function showFrame(frame: StockView['frame'], isPair = false) {
  shown = frame
  paired = isPair
}

/** 저장된 두 종목 설정은 실시간 시세가 있을 때만 화면에 적용한다. */
export function pairDisplay(view: StockView, live: boolean) {
  if (!live || !view.pair) return
  const frame: MinuteFrame = view.frame && isIntraday(view.frame) ? view.frame as MinuteFrame : '1m'
  return { frame, pair: { ...view.pair, frame: view.pair.frame ?? '1m' } }
}

export function rememberStockView(next: Partial<StockView>) {
  if (next.venue && filled && filled.venue !== next.venue) setOrderFill(undefined)
  remembered.set({ ...remembered.get(), ...next })
}

/** 목록에 있는지는 보지 않는다. 시세를 받을 수 있는지는 상세 창이 알린다 */
export const canShowStock = isSymbol

// 상세 창에서 보던 종목과 봉 주기. 창을 닫았다 열어도 남고,
// 홈이나 내 계좌에서 종목을 골라 창을 열 때도 여기에 적는다
import { STOCKS } from '../features/stock/mock'

export type StockView = { symbol: string; frame: 'day' | 'week' | 'month' }

let remembered: StockView = { symbol: STOCKS[0].symbol, frame: 'day' }

export const stockView = () => remembered

export function rememberStockView(next: Partial<StockView>) {
  remembered = { ...remembered, ...next }
  return remembered
}

export const canShowStock = (symbol: string) => STOCKS.some((stock) => stock.symbol === symbol)

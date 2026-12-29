// 브리핑 칸들이 종목에 대해 알아야 하는 것. 브리핑 화면과 내 탭이 함께 쓴다
import { useMemo } from 'react'
import type { Holding } from '../account/types'
import { quote, STOCKS } from '../stock/mock'
import { rankIssues, type Lookup } from './feed'
import { ISSUES, NEWS } from './mock'

export const lookup: Lookup = (symbol) => STOCKS.find((stock) => stock.symbol === symbol)

/** 오늘 등락률(%) */
export const rateOf = (symbol: string) => {
  const { price, prevClose } = quote(symbol)
  return (price / prevClose - 1) * 100
}

/** 소식이 있는 업종 */
export const SECTORS = [...new Set(STOCKS.filter((stock) => NEWS.some((item) => item.symbols.includes(stock.symbol))).map((stock) => stock.sector))]

/** 내 보유 비중이 큰 것부터 */
export function useIssues(holdings: Holding[]) {
  return useMemo(() => {
    const weights = new Map(holdings.map((holding) => [holding.symbol, holding.weightPct ?? 0]))
    return rankIssues(ISSUES, NEWS, (symbol) => weights.get(symbol) ?? 0)
  }, [holdings])
}

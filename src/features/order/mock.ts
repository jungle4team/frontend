// 화면에 미리 보여 줄 예시 잔고다. 실제 값이 아니고, 가상 잔고를 알려 주는 주소가 생기면 바꾼다
import type { Capacity } from './types'

const CASH = 1_805_299
const HOLDINGS: Record<string, number> = { '005930': 40, '000660': 12, '373220': 4, '035420': 6, '035720': 20, '105560': 6 }

export const orderCapacity = (symbol: string): Capacity => ({ cash: CASH, sellableQuantity: HOLDINGS[symbol] ?? 0 })

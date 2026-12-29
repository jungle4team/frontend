// 자동 시험에서만 쓰는 지어낸 계좌. 화면 코드에서 불러오지 않는다
import type { Balance, OrderStatus, TodayOrder } from './types'

const DEPOSIT = 2_312_000
const D2_DEPOSIT = 1_805_299

// 종목, 이름, 수량, 평균 단가, 현재가, 전일 종가
const HELD: [symbol: string, name: string, quantity: number, average: number, price: number, prevClose: number][] = [
  ['005930', '삼성전자', 40, 68_900, 72_400, 71_500],
  ['000660', 'SK하이닉스', 12, 178_000, 186_600, 189_300],
  ['373220', 'LG에너지솔루션', 4, 330_000, 340_000, 345_500],
  ['035420', 'NAVER', 6, 205_000, 198_100, 196_800],
  ['035720', '카카오', 20, 41_200, 39_850, 40_550],
  ['033780', 'KT&G', 5, 119_000, 128_000, 128_800],
  ['105560', 'KB금융', 6, 88_200, 96_400, 95_200],
  ['017670', 'SK텔레콤', 10, 54_800, 57_200, 57_500],
  ['015760', '한국전력', 20, 29_300, 28_500, 28_450],
  ['000100', '유한양행', 4, 134_000, 127_900, 128_200],
]

const round2 = (value: number) => Math.round(value * 100) / 100

export function balance(): Balance {
  const rows = HELD.map(([symbol, name, quantity, average, price, prevClose]) => {
    const day = round2((price / prevClose - 1) * 100)
    return {
      symbol,
      name,
      quantity,
      averagePriceKrw: average,
      currentPriceKrw: price,
      dayChangePct: day,
      evaluationPnlKrw: (price - average) * quantity,
      returnPct: round2((price / average - 1) * 100),
      evaluationAmountKrw: price * quantity,
    }
  })
  const holdingsValueKrw = rows.reduce((sum, row) => sum + row.evaluationAmountKrw, 0)
  const totalAssetsKrw = holdingsValueKrw + D2_DEPOSIT
  return {
    fetchedAt: '2026-12-24T06:30:00Z',
    depositKrw: DEPOSIT,
    d2EstimatedDepositKrw: D2_DEPOSIT,
    totalAssetsKrw,
    holdingsValueKrw,
    evaluationPnlKrw: rows.reduce((sum, row) => sum + row.evaluationPnlKrw, 0),
    holdings: rows.map((row) => ({ ...row, weightPct: round2((row.evaluationAmountKrw / totalAssetsKrw) * 100) })),
  }
}

function order(
  number: number,
  time: string,
  side: TodayOrder['side'],
  symbol: string,
  name: string,
  price: number,
  quantity: number,
  status: OrderStatus,
  filled = status === 'FILLED' ? quantity : 0,
): TodayOrder {
  const remaining = status === 'PENDING' || status === 'PARTIALLY_FILLED' ? quantity - filled : 0
  return {
    orderNo: String(number).padStart(10, '0'),
    originalOrderNo: null,
    orderRole: 'ORIGINAL',
    orderedAt: `2026-12-24T${time}:00+09:00`,
    symbol,
    name,
    side,
    orderType: '지정가',
    status,
    orderPriceKrw: price,
    quantity,
    filledQuantity: filled,
    remainingQuantity: remaining,
    cancelledQuantity: status === 'CANCELLED' ? quantity - filled : 0,
    rejectedQuantity: status === 'REJECTED' ? quantity : 0,
    filledAmountKrw: filled * price,
    unfilledAmountKrw: remaining * price,
  }
}

export const todayOrders = (): TodayOrder[] => [
  order(7, '10:40', 'BUY', '000100', '유한양행', 125_000, 5, 'CANCELLED'),
  order(6, '10:26', 'BUY', '015760', '한국전력', 27_600, 10, 'PARTIALLY_FILLED', 4),
  order(5, '10:12', 'BUY', '017670', 'SK텔레콤', 56_800, 2, 'FILLED'),
  order(4, '10:02', 'BUY', '035420', 'NAVER', 198_000, 30, 'REJECTED'),
  order(3, '09:44', 'SELL', '035720', '카카오', 40_400, 5, 'PENDING'),
  order(2, '09:31', 'BUY', '005930', '삼성전자', 71_100, 10, 'FILLED'),
  order(1, '09:00', 'SELL', '033780', 'KT&G', 127_500, 1, 'FILLED'),
]

// 화면을 만들기 위한 예시 값이다. 실제 계좌가 아니다.
// 로그인이 붙고 백엔드 계좌 주소를 부를 수 있게 되면 이 파일을 호출 코드로 바꾼다
import { dailyBars, STOCKS } from '../stock/mock'
import type { Balance, OrderStatus, TodayOrder } from './types'

const DEPOSIT = 2_312_000
const D2_DEPOSIT = 1_805_299

// 종목, 수량, 평균 단가. 시세 예시에 없는 종목은 현재가와 오늘 등락도 여기에 적는다
const HELD: [symbol: string, quantity: number, average: number, other?: [name: string, price: number, day: number]][] = [
  ['005930', 40, 68_900],
  ['000660', 12, 178_000],
  ['373220', 4, 330_000],
  ['035420', 6, 205_000],
  ['035720', 20, 41_200],
  ['033780', 5, 119_000, ['KT&G', 128_000, -0.62]],
  ['105560', 6, 88_200],
  ['017670', 10, 54_800, ['SK텔레콤', 57_200, -0.52]],
  ['015760', 20, 29_300, ['한국전력', 28_500, 0.18]],
  ['000100', 4, 134_000, ['유한양행', 127_900, -0.24]],
]

const round2 = (value: number) => Math.round(value * 100) / 100

export function balance(): Balance {
  const rows = HELD.map(([symbol, quantity, average, other]) => {
    const stock = STOCKS.find((item) => item.symbol === symbol)
    const [name, price, day] = other ?? [
      stock!.name,
      stock!.price,
      round2((stock!.price / dailyBars(symbol).at(-2)!.close - 1) * 100),
    ]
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

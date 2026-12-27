// 화면을 만들기 위한 예시 값이다. 실제 시세가 아니다.
// 백엔드에 시세 주소가 생기면 이 파일을 호출 코드로 바꾼다
import { tickSize } from '../../shared/format'
import type { Bar } from '../chart/types'
import type { Level, OrderBook, Stock, StockPrice } from './types'

type MockStock = Stock & {
  price: number
  sector: string
  /** 오늘 등락률(%). 없으면 예시 봉에서 정해진다 */
  day?: number
}

const stock = (symbol: string, name: string, sector: string, price: number, day?: number, market: Stock['market'] = 'KOSPI'): MockStock => ({ symbol, name, market, sector, price, day })

export const STOCKS: MockStock[] = [
  stock('005930', '삼성전자', '반도체', 72_400),
  stock('000660', 'SK하이닉스', '반도체', 186_600),
  stock('373220', 'LG에너지솔루션', '2차전지', 340_000),
  stock('035420', 'NAVER', '인터넷', 198_100),
  stock('035720', '카카오', '인터넷', 39_850),
  stock('005380', '현대차', '자동차', 242_000),
  stock('000270', '기아', '자동차', 98_700),
  stock('068270', '셀트리온', '바이오', 178_500),
  stock('105560', 'KB금융', '금융', 96_400),
  stock('005490', 'POSCO홀딩스', '철강', 312_500),
  stock('207940', '삼성바이오로직스', '바이오', 1_012_000),
  stock('055550', '신한지주', '금융', 52_300, 0.77),
  stock('017670', 'SK텔레콤', '통신', 57_200, -0.52),
  stock('015760', '한국전력', '전력', 28_500, 0.18),
  stock('033780', 'KT&G', '생활소비재', 128_000, -0.62),
  stock('000100', '유한양행', '제약', 127_900, -0.24),
  stock('012450', '한화에어로스페이스', '방산', 341_500, 4.11),
  stock('064350', '현대로템', '방산', 52_800, 2.92),
  stock('329180', 'HD현대중공업', '조선', 279_000, 1.64),
  stock('034020', '두산에너빌리티', '원전', 18_460, -1.18),
  stock('096770', 'SK이노베이션', '정유', 112_600, -2.34),
  stock('247540', '에코프로비엠', '2차전지', 128_700, -3.45, 'KOSDAQ'),
  stock('086520', '에코프로', '2차전지', 63_900, -2.74, 'KOSDAQ'),
  stock('196170', '알테오젠', '바이오', 312_000, -1.89, 'KOSDAQ'),
  stock('403870', 'HPSP', '반도체', 31_250, 2.46, 'KOSDAQ'),
]

const DAY = 86_400_000
const LAST_DAY = Date.UTC(2026, 11, 24)

const find = (symbol: string) => {
  const stock = STOCKS.find((item) => item.symbol === symbol)
  if (!stock) throw new Error(`예시에 없는 종목: ${symbol}`)
  return stock
}

// 열 때마다 같은 값이 나오는 난수
function seeded(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

const onTick = (price: number) => Math.round(price / tickSize(price)) * tickSize(price)

/** 지금 값과 전일 종가. 목록과 종목 머리에 쓴다 */
export function quote(symbol: string): StockPrice & { sector: string } {
  return { ...find(symbol), prevClose: dailyBars(symbol).at(-2)!.close }
}

/** 오래된 날부터. 마지막 종가는 지금 값과 같다 */
export function dailyBars(symbol: string, count = 250): Bar[] {
  const random = seeded(Number(symbol))
  const days: number[] = []
  for (let time = LAST_DAY; days.length < count; time -= DAY) {
    const weekday = new Date(time).getUTCDay()
    if (weekday !== 0 && weekday !== 6) days.unshift(time)
  }

  // 지금 값에서 거꾸로 만든다
  const { price, day } = find(symbol)
  const closes = [price]
  if (day !== undefined) closes.unshift(onTick(price / (1 + day / 100)))
  while (closes.length < count) closes.unshift(onTick(closes[0] / (1 + (random() - 0.49) * 0.035)))

  return days.map((time, i) => {
    const close = closes[i]
    const open = i === 0 ? close : onTick(closes[i - 1] * (1 + (random() - 0.5) * 0.008))
    const high = onTick(Math.max(open, close) * (1 + random() * 0.01))
    const low = onTick(Math.min(open, close) * (1 - random() * 0.01))
    return { time, open, high, low, close, volume: Math.round(200_000 + random() * 1_800_000) }
  })
}

export function orderBook(symbol: string): OrderBook {
  const random = seeded(Number(symbol) + 1)
  const quantity = () => Math.round(1_000 + random() * 80_000)
  const total = (levels: Level[]) => levels.reduce((sum, level) => sum + level.quantity, 0)
  const asks: Level[] = []
  const bids: Level[] = []
  let ask = find(symbol).price
  let bid = ask
  for (let i = 0; i < 10; i++) {
    ask += tickSize(ask)
    asks.push({ price: ask, quantity: quantity() })
    bids.push({ price: bid, quantity: quantity() })
    bid -= tickSize(bid - 1)
  }
  return { symbol, time: '15:30:00', asks, bids, totalAskQuantity: total(asks), totalBidQuantity: total(bids) }
}

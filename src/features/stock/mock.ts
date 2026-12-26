// 화면을 만들기 위한 예시 값이다. 실제 시세가 아니다.
// 백엔드에 시세 주소가 생기면 이 파일을 호출 코드로 바꾼다
import { tickSize } from '../../shared/format'
import type { Bar } from '../chart/types'
import type { Level, OrderBook, Stock } from './types'

type MockStock = Stock & { price: number }

export const STOCKS: MockStock[] = [
  { symbol: '005930', name: '삼성전자', market: 'KOSPI', price: 72_400 },
  { symbol: '000660', name: 'SK하이닉스', market: 'KOSPI', price: 186_600 },
  { symbol: '373220', name: 'LG에너지솔루션', market: 'KOSPI', price: 340_000 },
  { symbol: '035420', name: 'NAVER', market: 'KOSPI', price: 198_100 },
  { symbol: '035720', name: '카카오', market: 'KOSPI', price: 39_850 },
  { symbol: '005380', name: '현대차', market: 'KOSPI', price: 242_000 },
  { symbol: '000270', name: '기아', market: 'KOSPI', price: 98_700 },
  { symbol: '068270', name: '셀트리온', market: 'KOSPI', price: 178_500 },
  { symbol: '105560', name: 'KB금융', market: 'KOSPI', price: 96_400 },
  { symbol: '005490', name: 'POSCO홀딩스', market: 'KOSPI', price: 312_500 },
  { symbol: '207940', name: '삼성바이오로직스', market: 'KOSPI', price: 1_012_000 },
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

/** 오래된 날부터. 마지막 종가는 지금 값과 같다 */
export function dailyBars(symbol: string, count = 250): Bar[] {
  const random = seeded(Number(symbol))
  const days: number[] = []
  for (let time = LAST_DAY; days.length < count; time -= DAY) {
    const weekday = new Date(time).getUTCDay()
    if (weekday !== 0 && weekday !== 6) days.unshift(time)
  }

  // 지금 값에서 거꾸로 만든다
  const closes = [find(symbol).price]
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

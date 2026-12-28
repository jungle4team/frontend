// 시세 값을 화면에서 쓰는 모양으로 바꾼다
import { tickSize } from '../../shared/format'
import { aggregate, EXTENDED, REGULAR } from '../chart/frames'
import type { Bar } from '../chart/types'
import type { Candle, Tick, Venue } from './types'

export const VENUES: readonly { value: Venue; label: string }[] = [
  { value: 'KRX', label: 'KRX' },
  { value: 'NXT', label: 'NXT' },
  { value: 'INTEGRATED', label: '통합' },
]

/** 차트의 시각은 한국 시간을 UTC 칸에 그대로 적은 값이다 */
export const toBars = (tradingDay: string, candles: Candle[]): Bar[] =>
  candles.map(({ start, open, high, low, close, volume, state }) => ({ time: Date.parse(`${tradingDay}T${start}Z`), open, high, low, close, volume, pending: state === 'PROVISIONAL' }))

/** 1분봉을 묶어 만들 수 있는 분·시간봉 */
export const MINUTE_FRAMES = [
  { value: '1m', label: '1분' },
  { value: '3m', label: '3분' },
  { value: '5m', label: '5분' },
  { value: '10m', label: '10분' },
  { value: '15m', label: '15분' },
  { value: '30m', label: '30분' },
  { value: '1h', label: '1시간' },
] as const
export type MinuteFrame = (typeof MINUTE_FRAMES)[number]['value']

/** KRX는 정규장만, 대체거래소와 통합은 프리·애프터마켓까지 */
export const sessionOf = (venue: Venue) => (venue === 'KRX' ? REGULAR : EXTENDED)

/** 당일 1분봉을 고른 주기로 묶는다. 장 밖의 봉은 첫 칸이나 마지막 칸에 섞이므로 먼저 뺀다 */
export const minuteBars = (tradingDay: string, candles: Candle[], frame: MinuteFrame, venue: Venue): Bar[] => {
  const session = sessionOf(venue)
  // 마감 시각의 봉(KRX 15:30 동시호가)까지가 그 장이다
  const inside = candles.filter(({ start }) => {
    const at = Number(start.slice(0, 2)) * 60 + Number(start.slice(3, 5)) - session.open
    return at >= 0 && at <= session.minutes
  })
  const bars = toBars(tradingDay, inside)
  return frame === '1m' ? bars : aggregate(bars, frame, session)
}

/** 전일 종가는 오지 않아서 등락률로 거꾸로 센다. 색을 정할 때만 쓴다 */
export function prevCloseOf(tick: Tick | null): number | null {
  if (!tick || tick.changePercent === null || tick.changePercent <= -100) return null
  const raw = tick.price / (1 + tick.changePercent / 100)
  const step = tickSize(raw)
  return Math.round(raw / step) * step
}

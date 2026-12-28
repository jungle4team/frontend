// 시세 값을 화면에서 쓰는 모양으로 바꾼다
import { tickSize } from '../../shared/format'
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

/** 전일 종가는 오지 않아서 등락률로 거꾸로 센다. 색을 정할 때만 쓴다 */
export function prevCloseOf(tick: Tick | null): number | null {
  if (!tick || tick.changePercent === null || tick.changePercent <= -100) return null
  const raw = tick.price / (1 + tick.changePercent / 100)
  const step = tickSize(raw)
  return Math.round(raw / step) * step
}

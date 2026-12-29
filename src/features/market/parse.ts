// 서버에서 온 글을 확인해서 읽는다. 모양이 다르면 버린다
import type { Level } from '../stock/types'
import type { Book, Candle, ServerMessage, Tick } from './types'

type Raw = Record<string, unknown>

const object = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value: unknown): value is string => typeof value === 'string'
const count = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0
const percentOrNull = (value: unknown) => value === null || Number.isFinite(value)
const oneOf = (value: unknown, list: string[]) => text(value) && list.includes(value)

const VENUES = ['KRX', 'NXT', 'INTEGRATED']
const FRESHNESS = ['UNAVAILABLE', 'RECOVERING', 'FRESH', 'STALE']
const BOOK_STATES = ['WAITING', 'READY', 'STALE', 'NO_CAPACITY', 'REJECTED', 'TIMED_OUT']

const tick = (v: unknown): v is Tick =>
  object(v) &&
  text(v.time) &&
  count(v.price) &&
  (v.price as number) > 0 &&
  count(v.quantity) &&
  count(v.cumulativeVolume) &&
  percentOrNull(v.tradeStrengthPercent) &&
  percentOrNull(v.changePercent)

const levels = (v: unknown): v is Level[] => Array.isArray(v) && v.length === 10 && v.every((l) => object(l) && count(l.price) && count(l.quantity))

const book = (v: unknown): v is Book => {
  if (!object(v) || !text(v.time) || !levels(v.asks) || !levels(v.bids)) return false
  if (!count(v.totalAskQuantity) || !count(v.totalBidQuantity)) return false
  const ratio = v.quantityRatio
  return ratio === null || (object(ratio) && Number.isFinite(ratio.askPercent) && Number.isFinite(ratio.bidPercent))
}

const candle = (v: unknown): v is Candle =>
  object(v) &&
  text(v.start) &&
  /^\d\d:\d\d:\d\d$/.test(v.start) &&
  [v.open, v.high, v.low, v.close, v.volume].every(count) &&
  oneOf(v.state, ['PROVISIONAL', 'CONFIRMED'])

// 종류마다 data에 있어야 하는 것
const DATA: Record<string, (data: Raw) => boolean> = {
  subscribed: (d) => {
    // 최근 체결은 있을 때만 온다. 모양이 다르면 그것만 버리고 구독 답은 받는다
    const latest = d.latestTrade
    if (latest !== undefined && !(object(latest) && oneOf(latest.freshness, FRESHNESS) && tick(latest.tick))) delete d.latestTrade
    return true
  },
  gap: () => true,
  status: (d) => oneOf(d.trade, FRESHNESS) && oneOf(d.book, BOOK_STATES),
  trade: (d) => oneOf(d.freshness, FRESHNESS) && tick(d.tick),
  book: (d) => book(d.book),
  history: (d) => Array.isArray(d.candles) && d.candles.every(candle),
  candle: (d) => candle(d.candle),
}

export function parseMessage(raw: unknown): ServerMessage | null {
  if (!text(raw)) return null
  let v: unknown
  try {
    v = JSON.parse(raw)
  } catch {
    return null
  }
  if (!object(v) || !text(v.type) || !count(v.revision) || !text(v.tradingDay) || !oneOf(v.source, ['LIVE', 'REPLAY'])) return null
  const market = v.market
  const selected = object(market) && text(market.symbol) && oneOf(market.venue, VENUES) && text(market.tradingDay)
  const data = object(v.data) ? v.data : null

  const valid =
    v.type === 'connected' || v.type === 'unsubscribed'
      ? true
      : v.type === 'error'
        ? data !== null && text(data.code) && (market === undefined || selected)
        : selected && data !== null && (DATA[v.type]?.(data) ?? false)

  return valid ? (v as unknown as ServerMessage) : null
}

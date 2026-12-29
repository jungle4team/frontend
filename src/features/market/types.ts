// /ws/market 메시지. 이름과 값은 backend의 docs/market-websocket.md를 따른다
import type { Level } from '../stock/types'

export type Venue = 'KRX' | 'NXT' | 'INTEGRATED'
export type Source = 'LIVE' | 'REPLAY'
export type Market = { symbol: string; venue: Venue; tradingDay: string }
export type Selection = { symbol: string; venue: Venue }

export type ClientMessage =
  | ({ type: 'subscribe' } & Selection)
  | { type: 'history'; before: string } // KST HH:mm, 이 시각은 빼고
  | { type: 'unsubscribe' }

export type Freshness = 'UNAVAILABLE' | 'RECOVERING' | 'FRESH' | 'STALE'
export type BookState = 'WAITING' | 'READY' | 'STALE' | 'NO_CAPACITY' | 'REJECTED' | 'TIMED_OUT'

export type Tick = {
  time: string // KST HH:mm:ss
  price: number
  quantity: number
  cumulativeVolume: number
  tradeStrengthPercent: number | null
  changePercent: number | null
}

export type Book = {
  time: string
  asks: Level[]
  bids: Level[]
  totalAskQuantity: number
  totalBidQuantity: number
  quantityRatio: { askPercent: number; bidPercent: number } | null
}

export type Candle = {
  start: string // KST HH:mm:ss
  open: number
  high: number
  low: number
  close: number
  volume: number
  state: 'PROVISIONAL' | 'CONFIRMED'
}

export type ErrorCode = 'INVALID_REQUEST' | 'SUBSCRIPTION_UNAVAILABLE' | 'HISTORY_BUSY' | 'HISTORY_UNAVAILABLE'

type Envelope = { revision: number; source: Source; tradingDay: string }
type Selected<T extends string, D> = Envelope & { type: T; market: Market; data: D }

export type ServerMessage =
  | (Envelope & { type: 'connected' })
  | (Envelope & { type: 'unsubscribed' })
  | (Envelope & { type: 'error'; market?: Market; data: { code: ErrorCode } })
  | Selected<'subscribed', { latestTrade?: { freshness: Freshness; tick: Tick } }>
  | Selected<'status', { trade: Freshness; book: BookState }>
  | Selected<'trade', { freshness: Freshness; tick: Tick }>
  | Selected<'book', { book: Book }>
  | Selected<'history', { candles: Candle[] }>
  | Selected<'candle', { candle: Candle }>
  | Selected<'gap', unknown>

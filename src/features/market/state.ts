// 소켓 하나가 보여 주는 것. 메시지를 받으면 새 값을 돌려준다
import type { BookState, Book, Candle, Freshness, Selection, ServerMessage, Source, Tick } from './types'

export type MarketState = {
  /** off: 다시 붙어 봐도 시세 서버에 한 번도 연결되지 않았다. 화면은 예시 값을 쓴다 */
  link: 'connecting' | 'off' | 'open' | 'lost'
  source: Source | null
  tradingDay: string
  revision: number
  want: Selection
  /** 서버가 want를 확정했다. 이 뒤의 값만 받는다 */
  subscribed: boolean
  unavailable: boolean
  trade: Freshness
  bookState: BookState
  /** 빠진 체결이 있다. 새 체결이 올 때까지 가진 값을 믿지 않는다 */
  gap: boolean
  tick: Tick | null
  book: Book | null
  candles: Candle[]
  historyFailed: boolean
  /** 지난 분봉. wait: 첫 묶음이 아직 안 옴, idle: 더 청할 수 있음, loading: 청해 둠, done: 더 없음 */
  older: 'wait' | 'idle' | 'loading' | 'done'
}

const EMPTY = {
  subscribed: false,
  unavailable: false,
  trade: 'UNAVAILABLE',
  bookState: 'WAITING',
  gap: false,
  tick: null,
  book: null,
  candles: [],
  historyFailed: false,
  older: 'wait',
} satisfies Partial<MarketState>

export const initialState = (want: Selection): MarketState => ({
  link: 'connecting',
  source: null,
  tradingDay: '',
  revision: 0,
  want,
  ...EMPTY,
})

/** 종목이나 시장을 바꾸면 이전 것은 바로 비운다 */
export const selectState = (state: MarketState, want: Selection): MarketState => ({ ...state, ...EMPTY, want })

const same = (a: Selection | undefined, b: Selection) => a?.symbol === b.symbol && a.venue === b.venue

/**
 * 봉 하나를 넣거나 바꾼다. 거래량은 더하지 않고 서버가 준 값으로 바꾼다.
 * 확정된 봉은 임시 봉으로 되돌리지 않고, 늦게 온 이력은 빈 분을 채우거나 임시 봉을 확정할 때만 쓴다
 */
export function mergeCandle(list: Candle[], next: Candle, from: 'live' | 'history'): Candle[] {
  let lo = 0
  let hi = list.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (list[mid].start < next.start) lo = mid + 1
    else hi = mid
  }
  const old = list[lo]?.start === next.start ? list[lo] : undefined
  if (old) {
    if (old.state === 'CONFIRMED' && (next.state === 'PROVISIONAL' || from === 'history')) return list
    if (from === 'history' && next.state === 'PROVISIONAL') return list
  }
  const out = list.slice()
  out.splice(lo, old ? 1 : 0, next)
  return out
}

export function receive(state: MarketState, message: ServerMessage): MarketState {
  if (message.type === 'connected') {
    return {
      ...state,
      ...EMPTY,
      link: 'open',
      source: message.source,
      tradingDay: message.tradingDay,
      revision: message.revision,
    }
  }
  if (message.type === 'unsubscribed') return { ...state, ...EMPTY, revision: message.revision }
  if (message.type === 'error') {
    const current = !message.market || same(message.market, state.want)
    if (!current) return state
    if (message.data.code === 'SUBSCRIPTION_UNAVAILABLE') return { ...state, ...EMPTY, unavailable: true, revision: message.revision }
    if (message.data.code === 'HISTORY_UNAVAILABLE') return { ...state, historyFailed: true, older: state.older === 'loading' ? 'idle' : state.older }
    return state
  }
  if (message.type === 'subscribed') {
    if (!same(message.market, state.want)) return state
    // 최근 체결은 처음 보여 주는 값이다. 새 체결이 아니라서 봉의 거래량에는 더하지 않는다
    const latest = message.data.latestTrade
    return {
      ...state,
      ...EMPTY,
      subscribed: true,
      revision: message.revision,
      source: message.source,
      tradingDay: message.tradingDay,
      tick: latest?.tick ?? null,
      trade: latest?.freshness ?? 'UNAVAILABLE',
    }
  }

  // 여기부터는 시세. 지금 고른 것의 것이 아니면 버린다
  if (
    !state.subscribed ||
    message.revision !== state.revision ||
    message.source !== state.source ||
    message.tradingDay !== state.tradingDay ||
    !same(message.market, state.want)
  ) {
    return state
  }

  switch (message.type) {
    case 'status': {
      const { trade, book } = message.data
      // 호가가 준비 상태가 아니면 가진 호가를 버린다
      return { ...state, trade, bookState: book, book: book === 'READY' ? state.book : null, gap: trade === 'FRESH' ? false : state.gap }
    }
    case 'trade':
      return { ...state, tick: message.data.tick, trade: message.data.freshness, gap: message.data.freshness === 'FRESH' ? false : state.gap }
    case 'book':
      return { ...state, book: message.data.book }
    case 'candle':
      return { ...state, candles: mergeCandle(state.candles, message.data.candle, 'live') }
    case 'history': {
      const candles = message.data.candles.reduce((list, candle) => mergeCandle(list, candle, 'history'), state.candles)
      // 더 앞의 것을 청했는데 앞이 그대로면 끝까지 받은 것이다
      const end = state.older === 'done' || (state.older === 'loading' && candles[0]?.start === state.candles[0]?.start)
      return { ...state, historyFailed: false, candles, older: end ? 'done' : 'idle' }
    }
    case 'gap':
      return { ...state, gap: true }
    default:
      return state
  }
}

/** 주문의 참고가로 써도 되는 현재가. 늦거나, 빠졌거나, 끊겼으면 null */
export const referencePrice = (state: MarketState) =>
  state.link === 'open' && state.subscribed && state.trade === 'FRESH' && !state.gap ? (state.tick?.price ?? null) : null

/** 보여 줘도 되는 호가 */
export const visibleBook = (state: MarketState) => (state.link === 'open' && state.bookState === 'READY' ? state.book : null)

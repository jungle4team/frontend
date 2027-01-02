import { describe, expect, it } from 'vitest'
import { tradingDay } from './tradingDay'
import { parseMessage } from './parse'
import { initialState, mergeCandle, orderBlock, orderNote, receive, referencePrice, selectState, visibleBook, type MarketState } from './state'
import type { Candle, ServerMessage, Venue } from './types'
import { minuteBars, prevCloseOf, toBars } from './view'

// 모두 지어낸 값이다
const day = '2026-12-28'
const envelope = { revision: 1, source: 'REPLAY' as const, tradingDay: day }
const market = (venue: Venue = 'KRX', symbol = '005930') => ({ symbol, venue, tradingDay: day })
const tick = (price: number, over: object = {}) => ({ time: '12:30:00', price, quantity: 10, cumulativeVolume: 100, tradeStrengthPercent: null, changePercent: null, ...over })
const side = (start: number, step: number) => Array.from({ length: 10 }, (_, i) => ({ price: start + step * i, quantity: 5 + i }))
const book = { time: '12:30:00', asks: side(70100, 100), bids: side(70000, -100), totalAskQuantity: 95, totalBidQuantity: 95, quantityRatio: { askPercent: 50, bidPercent: 50 } }
const candle = (start: string, volume: number, state: Candle['state']): Candle => ({ start, open: 70000, high: 70200, low: 69900, close: 70100, volume, state })

const run = (state: MarketState, ...messages: ServerMessage[]) => messages.reduce(receive, state)
const msg = (type: string, data: object, over: object = {}) => ({ ...envelope, type, market: market(), data, ...over }) as unknown as ServerMessage

const subscribed = () =>
  run(initialState({ symbol: '005930', venue: 'KRX' }), { type: 'connected', ...envelope, revision: 0 }, msg('subscribed', {}))
const replayed = () =>
  run(subscribed(), msg('status', { trade: 'FRESH', book: 'READY' }), msg('trade', { freshness: 'FRESH', tick: tick(70100) }), msg('book', { book }))

const ready = replayed

describe('분봉 병합', () => {
  it('거래량을 더하지 않고 서버 값으로 바꾸며, 확정된 봉은 임시 봉으로 되돌리지 않는다', () => {
    let list = mergeCandle([], candle('12:30:00', 300, 'PROVISIONAL'), 'live')
    list = mergeCandle(list, candle('12:30:00', 800, 'PROVISIONAL'), 'live')
    expect(list.map((c) => c.volume)).toEqual([800])
    list = mergeCandle(list, candle('12:30:00', 810, 'CONFIRMED'), 'live')
    list = mergeCandle(list, candle('12:30:00', 800, 'PROVISIONAL'), 'live')
    expect(list.map((c) => c.volume)).toEqual([810])
  })

  it('확정 봉의 보정은 받는다', () => {
    const list = mergeCandle([candle('12:30:00', 810, 'CONFIRMED')], { ...candle('12:30:00', 810, 'CONFIRMED'), high: 70300 }, 'live')
    expect(list[0].high).toBe(70300)
  })

  it('늦게 온 이력은 빈 분을 채우거나 임시 봉을 확정할 때만 쓴다', () => {
    const live = [candle('12:31:00', 500, 'PROVISIONAL'), candle('12:32:00', 40, 'CONFIRMED')]
    const merged = [
      candle('12:30:00', 100, 'CONFIRMED'),
      candle('12:31:00', 450, 'PROVISIONAL'),
      candle('12:32:00', 30, 'CONFIRMED'),
    ].reduce((list, c) => mergeCandle(list, c, 'history'), live)
    expect(merged.map((c) => [c.start, c.volume])).toEqual([
      ['12:30:00', 100],
      ['12:31:00', 500],
      ['12:32:00', 40],
    ])
  })
})

describe('고른 것의 메시지만 받는다', () => {
  it('다른 시장, 다른 종목, 지난 revision은 버린다', () => {
    const state = ready()
    for (const over of [{ market: market('NXT') }, { market: market('KRX', '000660') }, { revision: 0 }, { source: 'LIVE' }]) {
      expect(run(state, msg('trade', { freshness: 'FRESH', tick: tick(1) }, over))).toBe(state)
    }
  })

  it('시장을 바꾸면 비우고, 새 subscribed 전에는 받지 않는다', () => {
    const state = selectState(ready(), { symbol: '005930', venue: 'NXT' })
    expect(state).toMatchObject({ tick: null, book: null, candles: [], subscribed: false })
    expect(run(state, msg('trade', { freshness: 'FRESH', tick: tick(70200) })).tick).toBeNull()
    const next = run(state, msg('subscribed', {}, { revision: 2, market: market('NXT') }), msg('trade', { freshness: 'FRESH', tick: tick(70300) }, { revision: 2, market: market('NXT') }))
    expect(next.tick?.price).toBe(70300)
  })

  it('거절되면 선택을 비우고 알 수 있게 한다', () => {
    const state = run(ready(), { ...envelope, revision: 2, type: 'error', data: { code: 'SUBSCRIPTION_UNAVAILABLE' } })
    expect(state).toMatchObject({ unavailable: true, subscribed: false, tick: null, book: null })
  })

  it('이력 오류가 나도 구독과 현재가는 남는다', () => {
    const state = run(ready(), msg('error', { code: 'HISTORY_UNAVAILABLE' }))
    expect(state).toMatchObject({ historyFailed: true, subscribed: true })
    expect(referencePrice(state)).toBe(70100)
  })
})

describe('주문 참고가', () => {
  it('정상이면 현재가와 호가를 쓴다', () => {
    expect(referencePrice(ready())).toBe(70100)
    expect(visibleBook(ready())?.asks[0].price).toBe(70100)
  })

  it('지연, 공백, 끊김에는 지난 가격을 쓰지 않는다', () => {
    expect(referencePrice(run(ready(), msg('status', { trade: 'STALE', book: 'STALE' })))).toBeNull()
    expect(referencePrice(run(ready(), msg('gap', { detectedAt: 'x' })))).toBeNull()
    expect(referencePrice({ ...ready(), link: 'lost' })).toBeNull()
    expect(visibleBook({ ...ready(), link: 'lost' })).toBeNull()
  })

  it('호가가 준비 상태가 아니면 숨기고, 다시 준비돼도 지난 호가를 살리지 않는다', () => {
    const late = run(ready(), msg('status', { trade: 'FRESH', book: 'TIMED_OUT' }))
    expect(visibleBook(late)).toBeNull()
    expect(visibleBook(run(late, msg('status', { trade: 'FRESH', book: 'READY' })))).toBeNull()
  })

  it('공백 뒤에 새 체결이 오면 다시 쓴다', () => {
    const state = run(ready(), msg('gap', { detectedAt: 'x' }), msg('trade', { freshness: 'FRESH', tick: tick(70400) }))
    expect(referencePrice(state)).toBe(70400)
  })
})

describe('서버 글 읽기', () => {
  const text = (over: object) => JSON.stringify({ ...envelope, type: 'trade', market: market(), data: { freshness: 'FRESH', tick: tick(70100) }, ...over })

  it('맞는 모양만 받는다', () => {
    expect(parseMessage(text({}))).not.toBeNull()
    expect(parseMessage(text({ data: { freshness: 'FRESH', tick: tick(70100, { tradeStrengthPercent: 0, quantity: 0 }) } }))).not.toBeNull()
    for (const broken of [
      'not json',
      text({ market: undefined }),
      text({ source: 'MOCK' }),
      text({ data: { freshness: 'FRESH', tick: tick(-1) } }),
      text({ data: { freshness: 'FRESH', tick: tick(70100, { changePercent: 'x' }) } }),
      text({ type: 'book', data: { book: { ...book, asks: book.asks.slice(1) } } }),
      text({ type: 'unknown' }),
    ]) {
      expect(parseMessage(broken)).toBeNull()
    }
  })
})

describe('화면 값', () => {
  it('분봉 시각은 한국 시간을 UTC 칸에 적는다', () => {
    expect(toBars(day, [candle('09:15:00', 1, 'CONFIRMED')])[0].time).toBe(Date.parse('2026-12-28T09:15:00Z'))
    // 값은 같고 확정만 돼도 화면이 다시 그려지도록 상태를 봉에 담는다
    expect(toBars(day, [candle('09:15:00', 1, 'PROVISIONAL')])[0].pending).toBe(true)
    expect(toBars(day, [candle('09:15:00', 1, 'CONFIRMED')])[0].pending).toBe(false)
    // 묶은 봉도 덜 확정된 분이 들어 있으면 진행 중이다
    expect(minuteBars(day, [candle('09:15:00', 1, 'CONFIRMED'), candle('09:16:00', 1, 'PROVISIONAL')], '5m', 'KRX')[0].pending).toBe(true)
  })

  it('전일 종가는 등락률로 세어 호가 단위에 맞춘다', () => {
    expect(prevCloseOf(tick(70200, { changePercent: 0.29 }))).toBe(70000)
    expect(prevCloseOf(tick(70200))).toBeNull()
  })
})

describe('구독 직후의 최근 체결', () => {
  const start = () => run(initialState({ symbol: '005930', venue: 'KRX' }), { type: 'connected', ...envelope, revision: 0 })

  it('있으면 처음 값으로 보이고 봉에는 더하지 않는다', () => {
    const state = run(start(), msg('subscribed', { latestTrade: { receivedAt: `${day}T03:30:00Z`, freshness: 'FRESH', tick: tick(70100) } }))
    expect([state.tick?.price, state.trade, referencePrice({ ...state, link: 'open' }), state.candles]).toEqual([70100, 'FRESH', 70100, []])
  })

  it('늦은 값이면 참고가로 쓰지 않는다', () => {
    const state = run(start(), msg('subscribed', { latestTrade: { freshness: 'STALE', tick: tick(70100) } }))
    expect([state.tick?.price, referencePrice(state)]).toEqual([70100, null])
  })

  it('모양이 다르면 최근 체결만 버리고 구독 답은 받는다', () => {
    const message = parseMessage(JSON.stringify({ ...envelope, type: 'subscribed', market: market(), data: { latestTrade: { freshness: 'FRESH', tick: { price: 0 } } } }))
    expect(message).toMatchObject({ type: 'subscribed', data: {} })
    expect(run(start(), message!)).toMatchObject({ subscribed: true, tick: null, trade: 'UNAVAILABLE' })
  })
})

describe('새 지정가 주문과 시세', () => {
  // 한국 시각 오후 4시와 오후 3시
  const after = new Date('2026-12-28T07:00:00Z')
  const regular = new Date('2026-12-28T06:00:00Z')
  const ready = (): MarketState => ({ ...replayed(), source: 'LIVE', tradingDay: tradingDay() })
  const nxt = (over: Partial<MarketState> = {}): MarketState => ({ ...ready(), want: { symbol: '005930', venue: 'NXT' }, ...over })

  it('받는 중이면 막지 않는다', () => {
    expect(orderBlock(ready())).toBe('')
    expect(orderNote(ready(), regular)).toBe('')
    expect(orderBlock(nxt())).toBe('')
    expect(orderNote(nxt(), after)).toBe('')
  })

  it.each<[string, Partial<MarketState>]>([
    ['재생 구독이면', { source: 'REPLAY' }],
    ['출처가 없으면', { source: null }],
    ['전날 구독이면', { tradingDay: '2000-01-01' }],
    ['끊겼으면', { link: 'lost' }],
    ['붙은 적이 없으면', { link: 'off' }],
    ['구독 전이면', { subscribed: false }],
    ['체결이 붙지 않았으면', { trade: 'UNAVAILABLE' }],
    ['받을 수 없는 종목이면', { unavailable: true }],
    ['호가 자리가 없으면', { bookState: 'NO_CAPACITY' }],
    ['빠진 체결이 있으면', { gap: true }],
    ['체결을 복구하는 중이면', { trade: 'RECOVERING' }],
    ['통합 시세면', { want: { symbol: '005930', venue: 'INTEGRATED' } }],
  ])('%s 막는다', (_, over) => {
    expect(orderBlock({ ...ready(), ...over })).not.toBe('')
  })

  it('호가가 늦거나 한쪽만 있거나 체결이 뜸한 것은 막지 않고 알리기만 한다', () => {
    const oneSided = { ...book, bids: side(0, 0) }
    for (const over of [{ bookState: 'STALE', book: null }, { bookState: 'WAITING', book: null }, { book: oneSided }, { book: { ...book, asks: [] } }] as Partial<MarketState>[]) {
      expect(orderBlock({ ...ready(), ...over })).toBe('')
      expect(orderNote({ ...ready(), ...over }, regular)).toContain('호가')
    }
    expect(orderBlock({ ...ready(), trade: 'STALE' })).toBe('')
  })

  it('오늘 첫 체결 전에는 KRX만 서버에 맡긴다', () => {
    const first = { trade: 'RECOVERING', tick: null } as const
    expect(orderBlock({ ...ready(), ...first })).toBe('')
    expect(orderBlock(nxt(first))).not.toBe('')
  })

  it.each([
    ['15:39', '06:39:00', false],
    ['15:40', '06:40:00', true],
    ['19:59', '10:59:59', true],
    ['20:00', '11:00:00', false],
  ])('NXT는 한국 시각 %s에 시간 안내를 맞게 한다', (_, utc, open) => {
    expect(orderNote(nxt(), new Date(`2026-12-28T${utc}Z`)) === '').toBe(open)
  })
})

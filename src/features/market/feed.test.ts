import { describe, expect, it } from 'vitest'
import { MarketFeed, type SocketLike } from './feed'

const day = '2026-12-28'

function setup() {
  const sockets: (SocketLike & { sent: unknown[]; closed: boolean })[] = []
  const frames: (() => void)[] = []
  const timers: { run: () => void; ms: number }[] = []
  const feed = new MarketFeed(
    { symbol: '005930', venue: 'KRX' },
    {
      open: () => {
        const socket = {
          readyState: 1,
          sent: [] as unknown[],
          closed: false,
          send(data: string) {
            this.sent.push(JSON.parse(data))
          },
          close() {
            this.closed = true
          },
          onopen: null,
          onmessage: null,
          onclose: null,
        }
        sockets.push(socket)
        return socket
      },
      frame: (run) => frames.push(run),
      later: (run, ms) => timers.push({ run, ms }),
      cancel: () => {},
    },
  )
  let revision = 0
  const push = (type: string, data: object = {}, venue?: string) => {
    if (type === 'subscribed') revision++
    const market = venue ? { symbol: '005930', venue, tradingDay: day } : undefined
    sockets.at(-1)!.onmessage!({ data: JSON.stringify({ type, revision, source: 'REPLAY', tradingDay: day, market, data }) })
  }
  const price = (value: number, venue = 'KRX') =>
    push('trade', { freshness: 'FRESH', tick: { time: '12:30:00', price: value, quantity: 1, cumulativeVolume: 1, tradeStrengthPercent: null, changePercent: null } }, venue)
  const drop = (code: number) => sockets.at(-1)!.onclose!({ code })
  return { feed, sockets, frames, timers, push, price, drop }
}

describe('MarketFeed', () => {
  it('connected를 받은 뒤에 구독한다', () => {
    const t = setup()
    t.feed.start()
    expect(t.sockets[0].sent).toEqual([])
    t.push('connected')
    expect(t.sockets[0].sent).toEqual([{ type: 'subscribe', symbol: '005930', venue: 'KRX' }])
  })

  it('답을 기다리는 동안 바꾸면 마지막 선택만 이어서 보낸다', () => {
    const t = setup()
    t.feed.start()
    t.push('connected')
    t.feed.select({ symbol: '005930', venue: 'NXT' })
    t.feed.select({ symbol: '005930', venue: 'INTEGRATED' })
    expect(t.sockets[0].sent).toHaveLength(1)
    t.push('subscribed', {}, 'KRX')
    expect(t.sockets[0].sent.at(-1)).toEqual({ type: 'subscribe', symbol: '005930', venue: 'INTEGRATED' })
    expect(t.feed.snapshot().subscribed).toBe(false)
    t.push('subscribed', {}, 'INTEGRATED')
    expect(t.feed.snapshot()).toMatchObject({ subscribed: true, want: { venue: 'INTEGRATED' } })
  })

  it('시세는 한 프레임에 한 번만 알린다', () => {
    const t = setup()
    t.feed.start()
    t.push('connected')
    t.push('subscribed', {}, 'KRX')
    let told = 0
    t.feed.subscribe(() => told++)
    t.price(70000)
    t.price(70100)
    t.price(70200)
    expect(told).toBe(0)
    expect(t.frames).toHaveLength(1)
    t.frames[0]()
    expect(told).toBe(1)
    expect(t.feed.snapshot().tick?.price).toBe(70200)
  })

  it('처음 연결에 실패해도 세 번까지 다시 붙어 보고, 그래도 안 되면 off로 둔다', () => {
    const t = setup()
    t.feed.start()
    for (let i = 0; i < 3; i++) {
      t.drop(1006)
      expect(t.feed.snapshot().link).toBe('connecting')
      t.timers.at(-1)!.run()
    }
    t.drop(1006)
    expect(t.feed.snapshot().link).toBe('off')
    expect(t.timers.map((timer) => timer.ms)).toEqual([1000, 2000, 4000])

    // 사람이 누르면 처음부터 다시 붙어 본다
    t.feed.reconnect()
    expect(t.feed.snapshot().link).toBe('connecting')
    t.push('connected')
    expect(t.sockets.at(-1)!.sent).toEqual([{ type: 'subscribe', symbol: '005930', venue: 'KRX' }])
  })

  it('처음부터 1008이면 다시 붙지 않는다', () => {
    const t = setup()
    t.feed.start()
    t.drop(1008)
    expect(t.feed.snapshot().link).toBe('off')
    expect(t.timers).toEqual([])
  })

  it('끊기면 값을 남긴 채 세 번까지 점점 늦게 다시 붙고, 새 연결에서 마지막 선택을 구독한다', () => {
    const t = setup()
    t.feed.start()
    t.push('connected')
    t.push('subscribed', {}, 'KRX')
    t.price(70000)
    t.frames[0]()
    t.drop(1001)
    expect(t.feed.snapshot()).toMatchObject({ link: 'lost', tick: { price: 70000 } })
    for (let i = 0; i < 3; i++) {
      t.timers.at(-1)!.run()
      t.drop(1006)
    }
    expect(t.timers.map((timer) => timer.ms)).toEqual([1000, 2000, 4000])

    t.feed.reconnect()
    t.push('connected')
    expect(t.feed.snapshot()).toMatchObject({ link: 'open', tick: null })
    expect(t.sockets.at(-1)!.sent).toEqual([{ type: 'subscribe', symbol: '005930', venue: 'KRX' }])
  })

  it('1008로 닫히면 스스로 다시 붙지 않는다', () => {
    const t = setup()
    t.feed.start()
    t.push('connected')
    t.drop(1008)
    expect(t.feed.snapshot().link).toBe('lost')
    expect(t.timers).toEqual([])
  })

  it('닫은 소켓의 메시지는 버린다', () => {
    const t = setup()
    t.feed.start()
    t.push('connected')
    const old = t.sockets[0]
    t.feed.stop()
    old.onmessage!({ data: JSON.stringify({ type: 'unsubscribed', revision: 9, source: 'REPLAY', tradingDay: day, data: {} }) })
    expect(t.feed.snapshot().revision).toBe(0)
    expect(old.closed).toBe(true)
  })

  it('지난 분봉은 가진 것보다 앞을 청한다', () => {
    const t = setup()
    t.feed.start()
    t.push('connected')
    t.push('subscribed', {}, 'KRX')
    t.push('candle', { candle: { start: '12:30:00', open: 1, high: 1, low: 1, close: 1, volume: 1, state: 'PROVISIONAL' } }, 'KRX')
    t.feed.retryHistory()
    expect(t.sockets[0].sent.at(-1)).toEqual({ type: 'history', before: '12:30' })
  })

  it('지난 분봉의 답이 끝내 안 오면 불러오는 중에 멈추지 않고 다시 청할 수 있게 한다', () => {
    const t = setup()
    const candle = (start: string) => ({ start, open: 1, high: 1, low: 1, close: 1, volume: 1, state: 'CONFIRMED' })
    t.feed.start()
    t.push('connected')
    t.push('subscribed', {}, 'KRX')
    t.push('history', { candles: [candle('12:29:00')] }, 'KRX')
    t.feed.loadOlder()
    t.push('error', { code: 'HISTORY_BUSY' }, 'KRX')
    t.timers.at(-1)!.run()
    expect(t.feed.snapshot()).toMatchObject({ historyFailed: true, older: 'idle' })
    t.feed.retryHistory()
    expect(t.sockets[0].sent.at(-1)).toEqual({ type: 'history', before: '12:29' })
  })

  const retried = () => {
    const t = setup()
    t.feed.start()
    t.push('connected')
    t.push('subscribed', {}, 'KRX')
    t.push('error', { code: 'HISTORY_UNAVAILABLE' }, 'KRX')
    t.feed.retryHistory()
    return t
  }

  it('첫 이력이 실패한 뒤 다시 청한 것도 답이 없으면 다시 청할 수 있게 한다', () => {
    const t = retried()
    t.push('error', { code: 'HISTORY_BUSY' }, 'KRX')
    t.timers.at(-1)!.run()
    expect(t.feed.snapshot()).toMatchObject({ historyFailed: true, older: 'wait' })
  })

  it('답이 왔거나 종목을 바꾼 뒤에는 앞서 건 기다림이 표시를 바꾸지 않는다', () => {
    const answered = retried()
    answered.push('history', { candles: [] }, 'KRX')
    answered.timers.at(-1)!.run()
    expect(answered.feed.snapshot().historyFailed).toBe(false)

    const moved = retried()
    moved.feed.select({ symbol: '000660', venue: 'KRX' })
    moved.timers.at(-1)!.run()
    expect(moved.feed.snapshot().historyFailed).toBe(false)
  })

  it('앞의 분봉은 첫 묶음이 온 뒤에 한 번씩 청하고, 앞이 더 없으면 그만둔다', () => {
    const t = setup()
    const candle = (start: string) => ({ start, open: 1, high: 1, low: 1, close: 1, volume: 1, state: 'CONFIRMED' })
    const asked = () => t.sockets[0].sent.filter((m) => (m as { type: string }).type === 'history')
    t.feed.start()
    t.push('connected')
    t.push('subscribed', {}, 'KRX')
    // 첫 묶음이 오기 전에 온 실시간 봉만으로는 청하지 않는다
    t.push('candle', { candle: candle('12:30:00') }, 'KRX')
    t.feed.loadOlder()
    expect(asked()).toEqual([])

    t.push('history', { candles: [candle('12:29:00')] }, 'KRX')
    t.feed.loadOlder()
    t.feed.loadOlder()
    expect(asked()).toEqual([{ type: 'history', before: '12:29' }])

    t.push('history', { candles: [candle('12:28:00')] }, 'KRX')
    t.feed.loadOlder()
    t.push('history', { candles: [] }, 'KRX')
    t.feed.loadOlder()
    expect(asked()).toEqual([
      { type: 'history', before: '12:29' },
      { type: 'history', before: '12:28' },
    ])
  })
})

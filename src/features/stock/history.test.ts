import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchHistory, historyPath } from './history'

const NOW = Date.parse('2026-12-29T01:00:00Z')
const candle = (tradingDay: string, close: number) => ({ tradingDay, open: close - 100, high: close + 200, low: close - 200, close, volume: 10 })
const reply = (body: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))

afterEach(() => vi.unstubAllGlobals())

describe('historyPath', () => {
  it('일봉은 1년, 주봉과 월봉은 5년을 수정주가로 부른다', () => {
    expect(historyPath('005930', 'KRX', 'day', NOW)).toBe('/api/stocks/005930/candles?venue=KRX&period=DAILY&basis=ADJUSTED&from=2025-12-29&to=2026-12-29')
    expect(historyPath('005930', 'NXT', 'week', NOW)).toContain('venue=NXT&period=WEEKLY&basis=ADJUSTED&from=2021-12-29')
    expect(historyPath('005930', 'KRX', 'month', NOW)).toContain('period=DAILY&basis=ADJUSTED&from=2021-12-29')
  })

  it('한국 날짜를 쓴다', () => {
    expect(historyPath('005930', 'KRX', 'day', Date.parse('2026-12-28T15:30:00Z'))).toContain('to=2026-12-29')
  })
})

describe('fetchHistory', () => {
  it('받은 봉을 차트 시각으로 바꾼다', async () => {
    reply({ data: { candles: [candle('2026-12-23', 70_000), candle('2026-12-24', 71_000)] } })
    const result = await fetchHistory('005930', 'KRX', 'day', NOW)
    expect(result).toMatchObject({ kind: 'real' })
    expect(result.kind === 'real' && result.bars.map((bar) => [new Date(bar.time).toISOString().slice(0, 10), bar.close])).toEqual([
      ['2026-12-23', 70_000],
      ['2026-12-24', 71_000],
    ])
  })

  it('월봉은 일봉을 달마다 묶는다', async () => {
    reply({ data: { candles: [candle('2026-11-30', 60_000), candle('2026-12-01', 70_000), candle('2026-12-24', 71_000)] } })
    const result = await fetchHistory('005930', 'KRX', 'month', NOW)
    expect(result.kind === 'real' && result.bars.map((bar) => [bar.close, bar.volume])).toEqual([
      [60_000, 10],
      [71_000, 20],
    ])
  })

  it('로그인이나 계좌가 없어 못 받으면 예시를 보인다', async () => {
    for (const status of [401, 403, 404]) {
      reply({}, status)
      expect(await fetchHistory('005930', 'KRX', 'day', NOW)).toEqual({ kind: 'sample' })
    }
  })

  it('받을 수 있는데 실패하면 예시로 채우지 않는다', async () => {
    reply({ status: 502, code: 'BAD_GATEWAY', message: '' }, 502)
    expect(await fetchHistory('005930', 'KRX', 'day', NOW)).toEqual({ kind: 'failed' })
    reply({ data: { candles: [{ tradingDay: '2026-12-24' }] } })
    expect(await fetchHistory('005930', 'KRX', 'day', NOW)).toEqual({ kind: 'failed' })
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))))
    expect(await fetchHistory('005930', 'KRX', 'day', NOW)).toEqual({ kind: 'failed' })
  })
})

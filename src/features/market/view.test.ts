import { describe, expect, it } from 'vitest'
import type { Candle, Venue } from './types'
import { minuteBars, type MinuteFrame } from './view'

const candles = (...starts: string[]) => starts.map((start): Candle => ({ start: `${start}:00`, open: 1, high: 1, low: 1, close: 1, volume: 1, state: 'CONFIRMED' }))
const volumes = (venue: Venue, frame: MinuteFrame, ...starts: string[]) =>
  minuteBars('2026-12-24', candles(...starts), frame, venue).map((bar) => [new Date(bar.time).toISOString().slice(11, 16), bar.volume])

describe('분봉 묶기', () => {
  it('정규장 밖의 봉은 첫 칸과 마지막 칸에 섞지 않는다. 15:30 마감 봉은 마지막 칸에 든다', () => {
    expect(volumes('KRX', '5m', '08:59', '09:00', '15:29', '15:30', '15:40')).toEqual([['09:00', 1], ['15:25', 2]])
    expect(volumes('KRX', '1m', '08:59', '09:00', '15:40')).toEqual([['09:00', 1]])
  })

  it('대체거래소와 통합은 08:00부터 20:00까지다', () => {
    expect(volumes('NXT', '1h', '07:59', '08:00', '20:00', '20:01')).toEqual([['08:00', 1], ['19:00', 1]])
  })
})

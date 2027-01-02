import { expect, it } from 'vitest'
import { aggregate, EXTENDED } from './frames'
import type { Bar } from './types'

const bar = (day: string, open: number, high: number, low: number, close: number): Bar => ({
  time: Date.parse(`${day}T00:00:00Z`), open, high, low, close, volume: 10,
})

it('일봉을 월요일에 시작하는 주봉으로 묶는다', () => {
  const days = [
    bar('2026-12-18', 100, 110, 90, 105), // 금
    bar('2026-12-21', 105, 120, 101, 118), // 월
    bar('2026-12-22', 118, 125, 95, 99), // 화
  ]
  const weeks = aggregate(days, 'week')
  expect(weeks).toHaveLength(2)
  expect(weeks[1]).toEqual({
    time: Date.parse('2026-12-21T00:00:00Z'), open: 105, high: 125, low: 95, close: 99, volume: 20,
  })
})

it('분봉은 장 시작부터 세고, 대체거래소의 프리마켓 봉은 정규장 첫 칸에 섞이지 않는다', () => {
  const at = (time: string): Bar => ({ ...bar('2026-12-28', 1, 1, 1, 1), time: Date.parse(`2026-12-28T${time}Z`) })
  const times = (bars: Bar[]) => bars.map((b) => [new Date(b.time).toISOString().slice(11, 16), b.volume])
  expect(times(aggregate([at('09:00:00'), at('09:04:00'), at('09:05:00')], '5m'))).toEqual([['09:00', 20], ['09:05', 10]])
  expect(times(aggregate([at('08:00:00'), at('08:30:00'), at('09:00:00'), at('19:59:00')], '30m', EXTENDED))).toEqual([
    ['08:00', 10], ['08:30', 10], ['09:00', 10], ['19:30', 10],
  ])
})

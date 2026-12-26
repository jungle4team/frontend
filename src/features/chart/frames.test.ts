import { expect, it } from 'vitest'
import { aggregate } from './frames'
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

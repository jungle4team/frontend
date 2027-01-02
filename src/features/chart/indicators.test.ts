import { expect, it } from 'vitest'
import { ema, rsi, sma } from './indicators'

it('단순이동평균은 창이 찰 때까지 비운다', () => {
  expect(sma([1, 2, 3, 4], 2)).toEqual([null, 1.5, 2.5, 3.5])
})

it('마지막 값만 바뀌면 그 자리부터 다시 계산해도 처음부터 계산한 것과 같다', () => {
  const values = [5, 6, 7, 9, 8, 10, 12, 11]
  const next = [...values.slice(0, -1), 20]
  const from = next.length - 1
  expect(sma(next, 3, sma(values, 3), from)).toEqual(sma(next, 3))
  expect(ema(next, 3, ema(values, 3), from)).toEqual(ema(next, 3))
})

it('오르기만 하면 RSI는 100이다', () => {
  const close = Array.from({ length: 20 }, (_, i) => 100 + i)
  expect(rsi(close, 14).value.at(-1)).toBe(100)
})

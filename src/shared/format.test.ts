import { expect, it } from 'vitest'
import { formatChange, formatSigned, tickSize } from './format'

it('가격대별 호가 단위를 돌려준다', () => {
  expect([1999, 2000, 19999, 20000, 199999, 200000, 500000].map(tickSize)).toEqual([1, 5, 10, 50, 100, 500, 1000])
})

it('등락에는 부호를 붙이고 0에는 붙이지 않는다', () => {
  expect(formatChange(72_400, 72_300)).toBe('+100 (+0.14%)')
  expect(formatChange(39_850, 40_050)).toBe('−200 (−0.50%)')
  expect(formatChange(100, 100)).toBe('0 (0.00%)')
  expect(formatSigned(-0.001, 2)).toBe('0.00')
})

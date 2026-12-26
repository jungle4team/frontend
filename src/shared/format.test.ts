import { expect, it } from 'vitest'
import { tickSize } from './format'

it('가격대별 호가 단위를 돌려준다', () => {
  expect([1999, 2000, 19999, 20000, 199999, 200000, 500000].map(tickSize)).toEqual([1, 5, 10, 50, 100, 500, 1000])
})

import { expect, it } from 'vitest'
import { maxQuantity, orderProblem, parseAmount, stepPrice } from './rules'

const capacity = { cash: 1_000_000, sellableQuantity: 10, at: 0 }

it('가격은 그 가격대의 호가 단위로 오르내린다', () => {
  expect([stepPrice(72_400, 1), stepPrice(72_400, -1)]).toEqual([72_500, 72_300])
  expect([stepPrice(199_900, 1), stepPrice(200_000, -1), stepPrice(200_000, 1)]).toEqual([200_000, 199_900, 200_500])
  expect([stepPrice(72_450, 1), stepPrice(72_450, -1)]).toEqual([72_500, 72_400])
  expect([stepPrice(0, -1), stepPrice(1, -1)]).toEqual([2, 2])
})

it('1원은 넣거나 내려서 만들 수 없고, 넣어도 주문하지 못한다', () => {
  expect(stepPrice(2, -1)).toBe(2)
  expect(stepPrice(3, -1)).toBe(2)
  expect(stepPrice(0, 1)).toBe(2)
  expect(stepPrice(1, 1)).toBe(2)
  expect(orderProblem('BUY', 1, 1, null)).toContain('1원으로는')
  expect(orderProblem('BUY', 2, 1, null)).toBeNull()
})

it('입력한 글에서 쉼표와 단위는 빼고 소수점 아래는 버린다', () => {
  expect(['72,400', '72,400원', '72,400.50', '', 'abc'].map(parseAmount)).toEqual([72_400, 72_400, 72_400, 0, 0])
})

it('살 때는 돈으로, 팔 때는 가진 수량으로 최대 수량이 정해진다', () => {
  expect(maxQuantity('BUY', 72_400, capacity)).toBe(13)
  expect(maxQuantity('SELL', 72_400, capacity)).toBe(10)
  expect(maxQuantity('BUY', 0, capacity)).toBe(0)
})

it('주문할 수 없는 까닭을 알려 준다', () => {
  expect(orderProblem('BUY', 72_400, 13, capacity)).toBeNull()
  expect(orderProblem('SELL', 72_400, 10, capacity)).toBeNull()
  expect(orderProblem('BUY', 0, 1, capacity)).toBe('가격을 넣어 주세요.')
  expect(orderProblem('BUY', 72_450, 1, capacity)).toBe('이 가격대는 100원 단위로 주문해요.')
  expect(orderProblem('BUY', 72_400, 0, capacity)).toBe('수량을 1주 이상 넣어 주세요.')
  // 매수 금액은 참고라 막지 않는다
  expect(orderProblem('BUY', 72_400, 14, capacity)).toBeNull()
  expect(orderProblem('SELL', 72_400, 11, capacity)).toBe('팔 수 있는 수량은 10주예요.')
})

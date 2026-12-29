import { expect, it } from 'vitest'
import { shortWon, sortRows, type StockRow } from './StockTable'

const row = (symbol: string, price?: number): StockRow => ({ symbol, name: symbol, sector: '', quote: price === undefined ? undefined : { price, prevClose: price } })
const byPrice = { value: (each: StockRow) => each.quote?.price }

it('값이 없는 종목은 어느 쪽으로 정렬해도 맨 뒤다', () => {
  const rows = [row('a', 10), row('b'), row('c', 30)]
  expect(sortRows(rows, byPrice, true).map((each) => each.symbol)).toEqual(['c', 'a', 'b'])
  expect(sortRows(rows, byPrice, false).map((each) => each.symbol)).toEqual(['a', 'c', 'b'])
})

it('시가총액은 조와 억으로 줄여 적는다', () => {
  expect(shortWon(431_500_000_000_000)).toBe('431.50조')
  expect(shortWon(123_400_000_000)).toBe('1,234억')
})

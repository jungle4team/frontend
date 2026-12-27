import { expect, it } from 'vitest'
import { STOCKS } from '../stock/mock'
import { allRows, filterRows, formatEok, sectorsOf, sortRows } from './rank'

const rows = allRows()

it('예시 종목은 모두 순위표에 올라온다', () => {
  expect(rows.map((row) => row.symbol)).toEqual(STOCKS.map((stock) => stock.symbol))
  expect(rows.every((row) => row.capEok > 0 && row.closes.length === 30)).toBe(true)
})

it('값이 없는 종목은 어느 쪽으로 늘어놓아도 맨 뒤다', () => {
  for (const descending of [true, false]) {
    const sorted = sortRows(rows, 'per', descending)
    const empty = sorted.filter((row) => row.per === null).length
    expect(sorted.slice(-empty).every((row) => row.per === null)).toBe(true)
  }
  expect(sortRows(rows, 'per', false)[0].per).toBe(Math.min(...rows.flatMap((row) => row.per ?? [])))
})

it('이름이나 코드로 찾고, 찾는 글이 없으면 시장과 업종으로 거른다', () => {
  expect(filterRows(rows, { query: ' 삼성 ', market: 'KOSDAQ' }).map((row) => row.name)).toEqual(['삼성전자', '삼성바이오로직스'])
  expect(filterRows(rows, { query: '000660' }).map((row) => row.name)).toEqual(['SK하이닉스'])
  const banks = filterRows(rows, { sector: '금융' })
  expect(banks.length).toBeGreaterThan(0)
  expect(banks.every((row) => row.sector === '금융')).toBe(true)
  expect(filterRows(rows, { market: 'KOSDAQ' }).every((row) => row.market === 'KOSDAQ')).toBe(true)
})

it('업종 요약은 종목 수가 맞고 많이 오른 업종이 앞이다', () => {
  const sectors = sectorsOf(rows)
  expect(sectors.reduce((sum, sector) => sum + sector.count, 0)).toBe(rows.length)
  expect(sectors.map((sector) => sector.changePct)).toEqual(sectors.map((sector) => sector.changePct).sort((a, b) => b - a))
})

it('억 원 값은 크면 조로 적는다', () => {
  expect(formatEok(820)).toBe('820억')
  expect(formatEok(12_300)).toBe('1.2조')
  expect(formatEok(4_322_280)).toBe('432조')
})

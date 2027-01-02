import { expect, it } from 'vitest'
import { addSaved, condition, loadSaved, numberOf, passes, PRESETS, sameConditions, type Saved } from './conditions'
import { allRows } from './rank'

const rows = allRows()
const names = (list: typeof rows) => list.map((row) => row.name)

it('모두 맞는 것과 하나라도 맞는 것을 고른다', () => {
  const cheap = [condition('per', '이하', 8), condition('div', '이상', 5)]
  const all = rows.filter((row) => passes(row, cheap, false))
  const any = rows.filter((row) => passes(row, cheap, true))
  expect(names(all)).toEqual(['기아'])
  expect(any.length).toBeGreaterThan(all.length)
  expect(rows.every((row) => passes(row, [], false))).toBe(true)
})

it('값이 없는 종목과 숫자가 아닌 기준은 맞지 않는다', () => {
  const noPer = rows.find((row) => row.per === null)!
  expect(passes(noPer, [condition('per', '이하', 1000)], false)).toBe(false)
  expect(rows.filter((row) => passes(row, [{ key: 'cap', dir: '이상', text: '' }], false))).toEqual([])
  expect(numberOf('1,200')).toBe(1200)
  expect(numberOf('−3')).toBe(-3)
})

it('조건 묶음은 저마다 다르고 같은 조건인지 알아본다', () => {
  for (const preset of PRESETS) {
    expect(PRESETS.filter((other) => sameConditions(other.conditions, preset.conditions))).toEqual([preset])
  }
  expect(sameConditions([condition('per', '이하', 12)], [{ key: 'per', dir: '이하', text: '12.0' }])).toBe(true)
})

it('저장은 번호를 이어 붙이고 다섯 개까지다', () => {
  let saved: Saved[] = []
  for (let i = 0; i < 7; i++) saved = addSaved(saved, [condition('cap')], false)
  expect(saved.map((s) => s.name)).toEqual(['내 조건 3', '내 조건 4', '내 조건 5', '내 조건 6', '내 조건 7'])
  expect(loadSaved()).toEqual([])
})

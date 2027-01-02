import { expect, it } from 'vitest'
import { isDark, readMode } from './theme'

const storage = (value: string | null) => ({ getItem: () => value })

it('저장한 값이 없거나 잘못됐으면 밝은 화면을 쓴다', () => {
  expect(readMode(storage(null))).toBe('light')
  expect(readMode(storage('blue'))).toBe('light')
  expect(readMode(storage('dark'))).toBe('dark')
})

it('저장소를 못 써도 밝은 화면을 쓴다', () => {
  const broken = { getItem: () => { throw new Error('blocked') } }
  expect(readMode(broken)).toBe('light')
})

it('시스템 설정은 컴퓨터의 값을 따른다', () => {
  expect(isDark('system', true)).toBe(true)
  expect(isDark('system', false)).toBe(false)
  expect(isDark('light', true)).toBe(false)
  expect(isDark('dark', false)).toBe(true)
})

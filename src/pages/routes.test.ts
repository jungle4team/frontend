import { expect, it } from 'vitest'
import { pageFromHash, TABS } from './routes'

it('주소의 # 뒤로 화면을 고른다', () => {
  for (const tab of TABS) expect(pageFromHash(`#${tab.value}`)).toBe(tab.value)
  expect(pageFromHash('#settings')).toBe('settings')
  expect(pageFromHash('#mypage')).toBe('mypage')
})

it('비었거나 모르는 주소는 주식현황이다', () => {
  expect(pageFromHash('')).toBe('stock')
  expect(pageFromHash('#nothing')).toBe('stock')
})

import { expect, it } from 'vitest'
import { DEFAULT_SETTINGS, GROUPS, parseMas, readSettings, toggle, tooFew } from './settings'

const item = (name: string) => GROUPS.flatMap((group) => group.items).find((i) => i.name === name)!

it('엔진 안 지표와 따로 계산하는 지표를 나눠 켜고 끈다', () => {
  const bb = toggle(DEFAULT_SETTINGS, item('볼린저밴드'), true)
  expect(bb.on).toEqual(['ma', 'vol', 'bb'])
  const cci = toggle(bb, item('CCI'), true)
  expect(cci.extras).toEqual(['cci'])
  expect(toggle(cci, item('이동평균선'), false).on).toEqual(['vol', 'bb'])
  // 두 번 켜도 하나다
  expect(toggle(cci, item('CCI'), true).extras).toEqual(['cci'])
})

it('이동평균 기간은 2~400일만, 다섯 개까지 작은 것부터', () => {
  expect(parseMas('60, 5 20,5')).toEqual([5, 20, 60])
  expect(parseMas('1, 500, 10, 20, 30, 40, 50, 60')).toEqual([10, 20, 30, 40, 50])
  expect(parseMas('없음')).toEqual([])
})

it('봉이 모자란 지표를 알려 준다', () => {
  const settings = { on: ['ma', 'ichimoku', 'rsi'] as const, extras: ['atr'] as const, mas: [5, 60] }
  expect(tooFew(30, { ...settings, on: [...settings.on], extras: [...settings.extras] })).toEqual(['이동평균 60', '일목균형표'])
  expect(tooFew(500, DEFAULT_SETTINGS)).toEqual([])
})

it('저장한 값이 이상하면 기본값을 쓴다', () => {
  expect(readSettings(null)).toEqual(DEFAULT_SETTINGS)
  expect(readSettings('{')).toEqual(DEFAULT_SETTINGS)
  expect(readSettings(JSON.stringify({ on: ['rsi', '없는 지표'], extras: 'x', mas: [1] }))).toEqual({ on: ['rsi'], extras: [], mas: [5, 20, 60] })
  expect(readSettings(JSON.stringify({ on: [], extras: ['sar'], mas: [10] }))).toEqual({ on: [], extras: ['sar'], mas: [10] })
})

import { expect, it } from 'vitest'
import { remembered, toggled, watchList } from './watch'

it('관심 종목은 누를 때마다 넣고 뺀다', () => {
  expect(toggled(['005930'], '000660')).toEqual(['005930', '000660'])
  expect(toggled(['005930', '000660'], '005930')).toEqual(['000660'])
})

it('최근 본 종목은 새것이 앞이고 겹치지 않으며 정한 수를 넘지 않는다', () => {
  expect(remembered(['005930', '000660'], '000660')).toEqual(['000660', '005930'])
  expect(remembered(['1', '2', '3'], '4', 3)).toEqual(['4', '1', '2'])
})

it('저장소가 없어도 관심 목록은 바뀐다', () => {
  watchList.set(['005930'])
  expect(watchList.get()).toEqual(['005930'])
})

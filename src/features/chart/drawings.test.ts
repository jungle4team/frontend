import { expect, it } from 'vitest'
import { isDrawing, loadDrawings, loadPen, DEFAULT_PEN } from './drawings'
import { DRAW_TOOLS, pointsOf } from './types'

const line = { id: 'd1', tool: 'trend', a: { t: 1, p: 100 }, b: { t: 2, p: 110 }, color: '#212529', width: 2, dash: 'solid' }

it('깨진 그림은 걸러낸다', () => {
  expect(isDrawing(line)).toBe(true)
  expect(isDrawing({ ...line, tool: 'star' })).toBe(false)
  expect(isDrawing({ ...line, b: { t: 2 } })).toBe(false)
  expect(isDrawing({ ...line, pts: [{ t: 1, p: 1 }, null] })).toBe(false)
  expect(isDrawing(null)).toBe(false)
})

it('저장소가 없으면 빈 값으로 시작한다', () => {
  expect(loadDrawings('005930')).toEqual([])
  expect(loadPen()).toEqual(DEFAULT_PEN)
})

it('도구마다 누르는 횟수가 정해져 있다', () => {
  const counts = Object.fromEntries(DRAW_TOOLS.map((tool) => [tool.key, pointsOf(tool.key)]))
  expect(DRAW_TOOLS).toHaveLength(22)
  expect([counts.hline, counts.trend, counts.channel, counts.position]).toEqual([1, 2, 3, 3])
})

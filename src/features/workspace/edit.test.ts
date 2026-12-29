import { describe, expect, it } from 'vitest'
import { addBlock, copyBlock, dragTo, EDGES, fill, grow, nudge, resizeTo, turnLine } from './edit'
import { blockInfo, GX, GY, overlaps, presetItems, type BlockType, type Item } from './layout'

const item = (id: string, type: BlockType, x: number, y: number, w: number, h: number): Item => ({ id, type, x, y, w, h })
const pair = () => [item('chart', 'chart', 0, 0, 30, 24), item('book', 'book', 30, 0, 18, 24)]
const rect = (items: Item[], id: string) => {
  const { x, y, w, h } = items.find((each) => each.id === id)!
  return [x, y, w, h]
}
/** 겹치지 않고, 화면 안에 있고, 최소 크기를 지킨다 */
const sound = (items: Item[]) =>
  items.every((a, n) => {
    const [w, h] = blockInfo(a.type).min
    return a.x >= 0 && a.y >= 0 && a.x + a.w <= GX && a.w >= w && a.h >= h && items.slice(n + 1).every((b) => !overlaps(a, b))
  })

describe('끌어 옮기기', () => {
  it('왼쪽 가장자리에 놓으면 반씩 나눠 나란히', () => {
    const start = [item('chart', 'chart', 0, 0, 30, 12), item('book', 'book', 30, 0, 18, 12)]
    const { items, hint } = dragTo(start, start[1], { x: 2, y: 6 }, { x: 0, y: 0 })
    expect(hint).toBe('차트 왼쪽에 나란히')
    expect([rect(items, 'book'), rect(items, 'chart')]).toEqual([[0, 0, 15, 12], [15, 0, 15, 12]])
    expect(rect(start, 'chart')).toEqual([0, 0, 30, 12])
  })

  it('가운데에 놓으면 자리를 바꾼다', () => {
    const start = pair()
    const { items, hint } = dragTo(start, start[1], { x: 15, y: 12 }, { x: 0, y: 0 })
    expect(hint).toBe('차트와 자리 바꾸기')
    expect([rect(items, 'book'), rect(items, 'chart')]).toEqual([[0, 0, 30, 24], [30, 0, 18, 24]])
    expect(sound(items)).toBe(true)
  })

  it('빈 곳에는 그대로 놓고, 새 블록도 끌어 넣는다', () => {
    const start = [item('chart', 'chart', 0, 0, 24, 12)]
    const { items, hint } = dragTo(start, item('watch', 'watch', 0, 0, 10, 12), { x: 40, y: 5 }, { x: 35.4, y: 4.6 })
    expect([hint, rect(items, 'watch')]).toEqual(['', [35, 5, 10, 12]])
  })
})

describe('크기 바꾸기', () => {
  it('늘리면 이웃이 자리를 내주고, 이웃은 최소 너비를 지킨다', () => {
    expect(rect(resizeTo(pair(), 'chart', 'e', 36, 0), 'book')).toEqual([36, 0, 12, 24])
    const far = resizeTo(pair(), 'chart', 'e', 48, 0)
    expect([rect(far, 'chart')[2], rect(far, 'book')]).toEqual([42, [42, 0, 6, 24]])
  })

  it('줄이면 빈칸이 남고, 최소보다 작아지지 않는다', () => {
    const items = resizeTo(pair(), 'chart', 'e', 1, 0)
    expect([rect(items, 'chart'), rect(items, 'book')]).toEqual([[0, 0, 14, 24], [30, 0, 18, 24]])
  })

  it('아래로 늘리면 밑의 블록이 밀린다', () => {
    const start = [item('chart', 'chart', 0, 0, 24, 12), item('book', 'book', 0, 12, 24, 10)]
    expect(rect(resizeTo(start, 'chart', 's', 0, 16), 'book')).toEqual([0, 16, 24, 10])
  })

  it('준비해 둔 배치의 어느 변을 어디로 끌어도 겹치거나 넘치지 않는다', () => {
    const items = presetItems('mix')
    for (const target of items)
      for (const edge of EDGES)
        for (const to of [-5, 0, 7, 19, 33, 48, 60])
          expect(sound(resizeTo(items, target.id, edge, to, to)), `${target.id} ${edge} ${to}`).toBe(true)
  })
})

it('화살표로 옮기고 늘린다. 오른쪽 끝에서는 왼쪽으로 늘어난다', () => {
  expect(rect(nudge(pair(), 'book', 1, 0), 'book')).toEqual([30, 0, 18, 24])
  expect(rect(nudge(pair(), 'chart', 0, 1), 'chart')).toEqual([0, 1, 30, 24])
  expect(rect(grow(pair(), 'book', 1, 0), 'book')).toEqual([29, 0, 19, 24])
  expect(rect(grow(pair(), 'book', 0, -1), 'book')).toEqual([30, 0, 18, 23])
})

it('빈틈 채우기는 위로 붙이고 빈칸을 메운다', () => {
  const items = fill([item('chart', 'chart', 2, 3, 20, 12), item('book', 'book', 30, 1, 10, 12)])
  expect([rect(items, 'chart'), rect(items, 'book')]).toEqual([[0, 0, 30, GY], [30, 0, 18, GY]])
  expect(sound(items)).toBe(true)
})

it('하나만 두는 블록은 더 넣지 않고, 둘째 차트에는 안 보고 있는 관심 종목을 고른다', () => {
  const seen = { followed: '005930', watched: ['005930', '000660'] }
  expect(addBlock([item('watch', 'watch', 0, 0, 10, 12)], 'watch', seen)).toBeNull()
  const first = addBlock([], 'chart', seen)!
  expect(first.added.symbol).toBeUndefined()
  const second = addBlock(first.items, 'chart', seen)!
  expect([second.added.id, second.added.symbol]).toEqual(['chart~2', '000660'])
  expect(copyBlock(second.items, 'chart~2', seen)!.added).toMatchObject({ id: 'chart~3', symbol: '000660' })
  expect(sound(second.items)).toBe(true)
})

describe('글과 구분선', () => {
  const seen = { followed: '005930', watched: ['005930', '000660'] }

  it('여러 개 놓고, 종목은 붙지 않는다', () => {
    const first = addBlock([], 'txt', seen)!
    const second = addBlock(first.items, 'txt', seen)!
    expect(second.added.id).toBe('txt~2')
    expect(second.added.symbol).toBeUndefined()
    expect(copyBlock(second.items, 'txt', seen)!.added.symbol).toBeUndefined()
  })

  it('빈틈 채우기는 글과 선을 늘리지 않는다', () => {
    const items = fill([{ id: 'line', type: 'line', x: 0, y: 3, w: 10, h: 1 }])
    expect(items[0]).toMatchObject({ y: 0, w: 10, h: 1 })
  })

  it('선의 방향을 바꾸면 길이를 옮기고 화면 안에 둔다', () => {
    const [line] = turnLine([{ id: 'line', type: 'line', x: 40, y: 0, w: 8, h: 1 }], 'line', 'v')
    expect(line).toMatchObject({ w: 1, h: 8, deco: { dir: 'v' } })
    const [back] = turnLine([line], 'line', 'h')
    expect(back).toMatchObject({ x: 36, w: 12, h: 1 })
  })
})

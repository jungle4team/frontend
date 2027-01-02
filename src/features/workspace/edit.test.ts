import { describe, expect, it } from 'vitest'
import { addBlock, copyBlock, dragTo, EDGES, fill, grow, insertSet, moveInto, nudge, pickSet, removeBlock, removePane, resizeTo, templateOf, turnLine } from './edit'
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

describe('탭 나누기', () => {
  const seen = { followed: '005930', watched: ['005930', '000660'] }
  const area: Item = { id: 'tabs', type: 'tabs', x: 0, y: 0, w: 24, h: 16, panes: { names: ['가', '나', '다'], current: 0 } }
  const book: Item = { id: 'book', type: 'book', x: 30, y: 0, w: 11, h: 12 }
  const find = (items: Item[], id: string) => items.find((item) => item.id === id)!

  it('영역 위에 끌어 놓으면 열어 둔 탭에 담고, 자리는 영역 기준이다', () => {
    const { items, hint } = dragTo([area, book], book, { x: 5, y: 5 }, { x: 4, y: 4 })
    expect(find(items, 'book')).toMatchObject({ x: 4, y: 4, inside: { id: 'tabs', pane: 0 } })
    expect(hint).toBe('탭 나누기 안에 넣기')
  })

  it('밖으로 끌면 빠진다', () => {
    const held: Item = { ...book, x: 0, y: 1, inside: { id: 'tabs', pane: 0 } }
    const { items } = dragTo([area, held], held, { x: 40, y: 3 }, { x: 34, y: 2 })
    expect(find(items, 'book').inside).toBeUndefined()
    expect(find(items, 'book')).toMatchObject({ x: 34, y: 2 })
  })

  it('주문 블록도 가려지지 않게 밖에 둔다', () => {
    const order: Item = { id: 'order', type: 'order', x: 30, y: 0, w: 12, h: 16 }
    expect(find(dragTo([area, order], order, { x: 5, y: 5 }, { x: 0, y: 2 }).items, 'order').inside).toBeUndefined()
    expect(find(addBlock([area], 'order', seen, 'tabs')!.items, 'order').inside).toBeUndefined()
  })

  it('주문 내역은 안에 들어가지 않는다', () => {
    const orders: Item = { id: 'acOrd', type: 'acOrd', x: 24, y: 0, w: 24, h: 10 }
    const { items } = dragTo([area, orders], orders, { x: 5, y: 5 }, { x: 0, y: 2 })
    expect(find(items, 'acOrd').inside).toBeUndefined()
  })

  it('고른 영역에 새 블록을 넣으면 탭 줄 아래에 놓인다', () => {
    const made = addBlock([area], 'book', seen, 'tabs')!
    expect(made.added).toMatchObject({ x: 0, y: 1, inside: { id: 'tabs', pane: 0 } })
  })

  it('밖의 블록을 빈 탭에 넣으면 영역을 채운다', () => {
    const items = moveInto([area, book], 'tabs', ['book'])
    expect(find(items, 'book')).toMatchObject({ x: 0, y: 1, w: 24, h: 15 })
  })

  it('영역은 안의 블록보다 작아지지 않는다', () => {
    const inner: Item = { id: 'book', type: 'book', x: 0, y: 1, w: 20, h: 10, inside: { id: 'tabs', pane: 1 } }
    const items = resizeTo([area, inner], 'tabs', 'se', 1, 1)
    expect(find(items, 'tabs')).toMatchObject({ w: 20, h: 11 })
  })

  it('영역을 빼면 안의 블록도 빠지고, 복제하면 함께 복제된다', () => {
    const items = moveInto([area, book], 'tabs', ['book'])
    expect(removeBlock(items, 'tabs')).toEqual([])
    const copy = copyBlock(items, 'tabs', seen)!
    expect(find(copy.items, 'book~2').inside).toEqual({ id: 'tabs~2', pane: 0 })
  })

  it('탭을 빼면 그 탭의 블록만 빠지고 뒤 탭의 번호를 당긴다', () => {
    const inner = (id: string, pane: number): Item => ({ id, type: 'book', x: 0, y: 1, w: 12, h: 10, inside: { id: 'tabs', pane } })
    const items = removePane([area, inner('book', 0), inner('book~2', 2)], 'tabs')
    expect(items.map((item) => item.id)).toEqual(['tabs', 'book~2'])
    expect(find(items, 'tabs').panes).toMatchObject({ names: ['나', '다'], current: 0 })
    expect(find(items, 'book~2').inside!.pane).toBe(1)
  })
})

describe('블록 모음', () => {
  const chart: Item = { id: 'chart', type: 'chart', x: 0, y: 0, w: 24, h: 14 }
  const area: Item = { id: 'tabs', type: 'tabs', x: 10, y: 4, w: 24, h: 14, panes: { names: ['가', '나'], current: 1 } }
  const inner: Item = { id: 'book', type: 'book', x: 0, y: 1, w: 12, h: 10, inside: { id: 'tabs', pane: 1 } }

  it('자리 관계를 지키며 빈 곳에 넣고, 번호를 새로 매긴다', () => {
    const set: Item[] = [
      { id: 'chart', type: 'chart', x: 0, y: 0, w: 20, h: 12 },
      { id: 'book', type: 'book', x: 20, y: 0, w: 10, h: 12 },
    ]
    const made = insertSet([chart], set)!
    expect(made.added.map(({ id, x, y }) => ({ id, x, y }))).toEqual([
      { id: 'chart~2', x: 0, y: 14 },
      { id: 'book', x: 20, y: 14 },
    ])
  })

  it('하나만 두는 블록이 이미 있으면 빼고 넣고, 넣을 게 없으면 null', () => {
    const watch: Item = { id: 'watch', type: 'watch', x: 0, y: 0, w: 10, h: 12 }
    expect(insertSet([watch], [watch])).toBeNull()
    expect(insertSet([watch], [watch, chart])!.added.map((item) => item.type)).toEqual(['chart'])
  })

  it('담긴 블록이 영역보다 앞에 적혀 있어도 새 영역을 따라간다', () => {
    const made = insertSet([area, inner], [inner, area])!
    expect(made.added.find((item) => item.type === 'book')!.inside).toEqual({ id: 'tabs~2', pane: 1 })
  })

  it('영역을 고르면 안의 블록도 담고, 안의 블록만 고르면 화면 자리로 담는다', () => {
    expect(pickSet([chart, area, inner], ['tabs']).map((item) => item.id)).toEqual(['tabs', 'book'])
    expect(pickSet([chart, area, inner], ['book'])).toEqual([{ id: 'book', type: 'book', x: 10, y: 5, w: 12, h: 10 }])
  })

  it('템플릿은 왼쪽 위에 놓고 첫 탭을 연 모습이다', () => {
    const [made, child] = templateOf([chart, area, inner], 'tabs')
    expect(made).toMatchObject({ x: 0, y: 0, panes: { current: 0 } })
    expect(child).toEqual(inner)
  })
})

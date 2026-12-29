import { describe, expect, it } from 'vitest'
import { blockInfo, follows, GX, GY, nextId, overlaps, pack, PRESETS, presetItems, rowsOf, spot, type Item, type PresetId } from './layout'
import { addTab, canStep, commitItems, freeName, getTabs, homeTab, MAX_TABS, NAME_LENGTH, parseTabs, removeTab, renameTab, setTabs, stepItems, type Tabs } from './tabs'

const item = (id: string, x: number, y: number, w: number, h: number): Item => ({ id, type: 'chart', x, y, w, h })

describe('자리', () => {
  it('겹친 블록만 아래로 밀고 첫 블록은 둔다', () => {
    const moved = item('a', 0, 0, 10, 10)
    const items = [moved, item('b', 5, 5, 10, 10), item('c', 30, 0, 10, 10)]
    pack(items, moved)
    expect(items.map((i) => [i.x, i.y])).toEqual([[0, 0], [5, 10], [30, 0]])
  })

  it('빈 곳을 먼저 쓰고 없으면 맨 아래', () => {
    expect(spot([item('a', 0, 0, 24, 24)], 12, 8)).toEqual({ x: 24, y: 0, w: 12, h: 8 })
    expect(spot([item('a', 0, 0, GX, GY)], 12, 8)).toEqual({ x: 0, y: GY, w: 12, h: 8 })
  })

  it('둘째 블록부터 번호를 붙이고, 넘치면 줄이 늘어난다', () => {
    expect(nextId([item('chart', 0, 0, 1, 1), item('chart~2', 0, 0, 1, 1)], 'chart')).toBe('chart~3')
    expect(rowsOf([item('a', 0, 20, 1, 10)])).toBe(30)
    expect(rowsOf([])).toBe(GY)
  })

  it('준비해 둔 배치는 화면 안에 있고, 최소 크기를 지키고, 겹치지 않는다', () => {
    for (const id of Object.keys(PRESETS) as PresetId[]) {
      const items = presetItems(id)
      for (const [n, a] of items.entries()) {
        const [w, h] = blockInfo(a.type).min
        expect(a.x + a.w, id).toBeLessThanOrEqual(GX)
        expect(a.y + a.h, id).toBeLessThanOrEqual(GY)
        expect([a.w >= w, a.h >= h], `${id} ${a.id}`).toEqual([true, true])
        for (const b of items.slice(n + 1)) expect(overlaps(a, b), `${id} ${a.id}/${b.id}`).toBe(false)
      }
    }
  })
})

describe('탭 목록', () => {
  const two = (): Tabs => addTab(addTab({ list: [], current: 0, next: 1 }, '아침', []), '아침', presetItems('watch'))

  it('만들면 그 탭을 보고, 같은 이름에는 번호가 붙는다', () => {
    const tabs = two()
    expect(tabs.list.map((tab) => tab.name)).toEqual(['아침', '아침 2'])
    expect(tabs.current).toBe(2)
    expect(freeName(tabs.list, '아침')).toBe('아침 3')
  })

  it('긴 이름은 번호까지 넣어 정한 길이 안에 둔다. 다시 읽어도 번호가 남는다', () => {
    const long = '가'.repeat(NAME_LENGTH + 3)
    const tabs = addTab(addTab({ list: [], current: 0, next: 1 }, long, []), long, [])
    expect(tabs.list[1].name).toBe(`${'가'.repeat(NAME_LENGTH - 2)} 2`)
    expect(parseTabs(JSON.stringify(tabs)).list.map((tab) => tab.name)).toEqual(tabs.list.map((tab) => tab.name))
  })

  it('지금 탭을 지우면 앞 탭을 보고, 다 지우면 아무것도 안 고른다', () => {
    const one = removeTab(two(), 2)
    expect([one.current, one.list.length, one.next]).toEqual([1, 1, 3])
    expect(removeTab(one, 1).current).toBe(0)
  })

  it('탭은 정해진 수까지만 만든다', () => {
    let tabs: Tabs = { list: [], current: 0, next: 1 }
    for (let i = 0; i < MAX_TABS + 2; i++) tabs = addTab(tabs, '탭', [])
    expect(tabs.list).toHaveLength(MAX_TABS)
  })

  it('저장한 값이 깨졌으면 그 블록만 버린다', () => {
    const bad = { list: [{ id: 3, name: '아침', items: [item('chart', 0, 0, 10, 10), { id: 'x', type: 'none', x: 0, y: 0, w: 1, h: 1 }, item('b', 45, 0, 10, 10)] }, { id: 4 }], current: 9, next: 1 }
    const tabs = parseTabs(JSON.stringify(bad))
    expect(tabs.list.map((tab) => [tab.id, tab.items.length])).toEqual([[3, 1]])
    expect([tabs.current, tabs.next]).toEqual([3, 4])
    expect(parseTabs('{').list).toEqual([])
    expect(parseTabs(null).list).toEqual([])
  })
})

describe('내 탭 편집', () => {
  it('바꾼 배치는 되돌리고 다시 할 수 있다', () => {
    setTabs(addTab({ list: [], current: 0, next: 1 }, '아침', presetItems('watch')))
    const id = getTabs().current
    commitItems(id, getTabs().list[0].items)
    expect(canStep(id)).toEqual({ undo: false, redo: false })
    commitItems(id, [])
    expect(canStep(id)).toEqual({ undo: true, redo: false })
    stepItems(id, false)
    expect(getTabs().list[0].items).toHaveLength(3)
    stepItems(id, true)
    expect(getTabs().list[0].items).toHaveLength(0)
  })

  it('이름은 비우면 그대로 두고, 모르는 종목은 저장에서 버린다', () => {
    const tabs = addTab({ list: [], current: 0, next: 1 }, '아침', [])
    expect(renameTab(tabs, 1, '  ').list[0].name).toBe('아침')
    expect(renameTab(tabs, 1, '점심').list[0].name).toBe('점심')
    const [chart] = presetItems('watch').filter((item) => item.type === 'chart')
    const saved = { list: [{ id: 1, name: '아침', start: '000660', items: [{ ...chart, symbol: '999999' }] }], current: 1, next: 2 }
    const [read] = parseTabs(JSON.stringify(saved)).list
    expect([read.start, read.items[0].symbol]).toEqual(['000660', undefined])
  })
})

it('홈에서 열 탭은 종목을 따라가는 블록이 있어야 하고, 지우면 상세 창으로 돌아간다', () => {
  const start: Tabs = { list: [], current: 0, next: 1 }
  const tabs = { ...addTab(addTab(start, '종목', presetItems('watch')), '아침', presetItems('open')), home: 1 }
  expect(homeTab(tabs)?.name).toBe('종목')
  expect(homeTab({ ...tabs, home: 2 })).toBeUndefined()
  expect(removeTab(tabs, 1).home).toBeUndefined()
  expect(removeTab(tabs, 2).home).toBe(1)
  expect(parseTabs(JSON.stringify(tabs)).home).toBe(1)
  expect(parseTabs(JSON.stringify({ ...tabs, home: 9 })).home).toBeUndefined()
})

it('주문 블록은 지금 보는 종목만 따라가고, 저장값에 종목이 적혀 있어도 버린다', () => {
  const order = { ...item('order', 0, 0, 12, 16), type: 'order' as const, symbol: '000660' }
  const read = parseTabs(JSON.stringify({ list: [{ id: 1, name: '주문', items: [order] }], current: 1, next: 2 })).list[0].items[0]
  expect(read.symbol).toBeUndefined()
  expect(follows(read)).toBe(true)
  expect(blockInfo('order').many).toBeUndefined()
})

describe('저장한 탭 나누기', () => {
  const read = (items: unknown[]) => parseTabs(JSON.stringify({ list: [{ id: 1, name: '가', items }], current: 1, next: 2 })).list[0].items

  it('안쪽 탭과 담긴 자리를 되살리고, 없는 영역에 담긴 블록은 꺼낸다', () => {
    const [area, inner, lost] = read([
      { id: 'tabs', type: 'tabs', x: 0, y: 0, w: 24, h: 14, panes: { names: ['호가', '정보'], current: 7, color: 'red' } },
      { id: 'book', type: 'book', x: 0, y: 1, w: 12, h: 10, inside: { id: 'tabs', pane: 1 } },
      { id: 'chart', type: 'chart', x: 0, y: 20, w: 24, h: 14, inside: { id: 'none', pane: 0 } },
    ])
    expect(area.panes).toEqual({ names: ['호가', '정보'], current: 0 })
    expect(inner.inside).toEqual({ id: 'tabs', pane: 1 })
    expect(lost.inside).toBeUndefined()
  })
})

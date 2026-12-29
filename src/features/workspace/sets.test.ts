import { describe, expect, it } from 'vitest'
import { insertSet } from './edit'
import { addSet, parseSets, SET_MAX, SETS, type BlockSet } from './sets'

const item = { id: 'book', type: 'book', x: 0, y: 0, w: 11, h: 12 } as const

describe('저장한 모음', () => {
  it('깨진 모음과 빈 모음은 버린다', () => {
    const text = JSON.stringify([{ id: 'a', name: '가', items: [item, { id: 'x', type: 'none' }], tpl: true }, { id: 'b', name: '', items: [item] }, { id: 'c', name: '다', items: [] }, null])
    expect(parseSets(text)).toEqual([{ id: 'a', name: '가', items: [item], tpl: true }])
    expect(parseSets('{')).toEqual([])
    expect(parseSets('{}')).toEqual([])
  })

  it('새것이 위로 오고 정한 수를 넘지 않는다', () => {
    let list: BlockSet[] = []
    for (let n = 0; n <= SET_MAX; n++) list = addSet(list, { id: `${n}`, name: `모음 ${n}`, items: [item] })
    expect(list).toHaveLength(SET_MAX)
    expect(list[0].id).toBe(`${SET_MAX}`)
  })

  it('정해 둔 모음은 빈 탭에 모두 겹치지 않고 들어간다', () => {
    for (const set of SETS) {
      const made = insertSet([], set.items)!
      expect(made.added).toHaveLength(set.items.length)
      expect(made.items.map(({ x, y }) => [x, y])).toEqual(set.items.map(({ x, y }) => [x, y]))
    }
  })
})

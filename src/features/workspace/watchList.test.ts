import { describe, expect, it } from 'vitest'
import { allRows } from '../screener/rank'
import { pickRows } from './watchList'

const rows = allRows()
const lists = { watched: ['005930', '000660'], held: ['999999', '035420'], recent: [] }
const pick = (change: Partial<Parameters<typeof pickRows>[1]>) => pickRows(rows, { tab: 'watch', rank: 'up', query: '', ...lists, ...change })

describe('관심 종목 블록의 목록', () => {
  it('고른 목록의 순서대로 보여 주고, 예시에 없는 종목은 값 없이 둔다', () => {
    expect(pick({}).map((line) => line.symbol)).toEqual(['005930', '000660'])
    expect(pick({ tab: 'held' }).map((line) => [line.symbol, Boolean(line.row)])).toEqual([
      ['999999', false],
      ['035420', true],
    ])
    expect(pick({ tab: 'recent' })).toEqual([])
  })

  it('순위는 고른 기준으로 늘어놓는다', () => {
    const changes = pick({ tab: 'rank', rank: 'down' }).map((line) => line.row!.changePct)
    expect(changes).toEqual([...changes].sort((a, b) => a - b))
    expect(changes.length).toBeLessThanOrEqual(20)
  })

  it('찾는 글이 있으면 모든 종목에서 찾는다', () => {
    expect(pick({ tab: 'recent', query: '삼성' }).map((line) => line.row!.name)).toContain('삼성바이오로직스')
    expect(pick({ query: '035720' }).map((line) => line.symbol)).toEqual(['035720'])
  })
})

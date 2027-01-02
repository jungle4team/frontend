import { describe, expect, it } from 'vitest'
import { detailPath, feedOf, itemOf, listPath, originalLink, type Article, type Filters } from './documents'

const filters: Filters = { kind: '공시', from: '2026-12-30', to: '', sort: 'asc' }

describe('브리핑 조회 규격', () => {
  it('다음 페이지에서 같은 조건과 커서를 보존하고 미지원 조건을 전송하지 않는다', () => {
    const url = new URL(listPath(filters, 'x+&/='), 'https://localhost')
    expect(url.pathname).toBe('/api/briefing/news')
    expect(Object.fromEntries(url.searchParams)).toEqual({ kind: '공시', from: filters.from, sort: 'asc', limit: '15', cursor: 'x+&/=' })
    expect(() => listPath({ ...filters, to: '2026-12-29' })).toThrow()
  })
  it('경로에 원문 식별자를 인코딩하고 조회한 버전이 다르면 표시하지 않는다', () => {
    const row: Article = { id: 'DART:1?x', version: 2, date: '2026-12-30', time: null, kind: '공시',
      symbols: [], originalId: null, source: 'DART', title: '', url: null }
    expect(detailPath(row)).toBe('/api/briefing/news/DART%3A1%3Fx?version=2')
    expect(() => itemOf({ item: { ...row, version: 1 } }, row)).toThrow()
    expect(itemOf({ item: row }, row)).toBe(row)
    expect(() => feedOf({ items: [row] })).toThrow()
  })
  it('원문은 외부 웹 링크만 연다', () => {
    expect(originalLink('https://example.org/report')).toBe('https://example.org/report')
    for (const url of [null, '/api', 'javascript:alert(1)', 'data:text/plain,test', 'https://x@y.example']) {
      expect(originalLink(url)).toBeNull()
    }
  })
})

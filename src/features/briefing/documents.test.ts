import { describe, expect, it } from 'vitest'
import { connectedAccounts, detailPath, emptyMessage, feedOf, itemOf, listPath, message, originalLink, type Article, type Filters } from './documents'

const filters: Filters = { kind: '공시', from: '2026-12-30', to: '', sort: 'asc', scope: '전체', sector: '' }
const params = (input: Filters, cursor?: string) => new URL(listPath(input, cursor), 'https://localhost').searchParams

describe('브리핑 조회 규격', () => {
  it('다음 페이지에서 같은 조건과 커서를 보존하고 미지원 조건을 전송하지 않는다', () => {
    const url = new URL(listPath(filters, 'x+&/='), 'https://localhost')
    expect(url.pathname).toBe('/api/briefing/news')
    expect(Object.fromEntries(url.searchParams)).toEqual({ kind: '공시', from: filters.from, sort: 'asc', limit: '15', cursor: 'x+&/=' })
    expect(() => listPath({ ...filters, to: '2026-12-29' })).toThrow()
  })
  it('보유·업종과 기간을 다음 페이지에도 그대로 보내고 업종 이름을 인코딩한다', () => {
    const query: Filters = { ...filters, scope: '보유', accountId: 17, sector: 'IT & 반도체', to: '2027-01-02' }
    expect(Object.fromEntries(params(query, 'a+b/=='))).toEqual({
      kind: '공시', from: filters.from, to: query.to, sort: 'asc', limit: '15',
      scope: '보유', accountId: '17', sector: query.sector, cursor: 'a+b/==',
    })
  })
  it('관심과 전체에는 이전에 선택했던 계좌를 보내지 않는다', () => {
    const input = { ...filters, accountId: 17 }
    const watch = params({ ...input, scope: '관심', sector: '금융' })
    expect(watch.get('scope')).toBe('관심')
    expect(watch.get('sector')).toBe('금융')
    expect(watch.has('accountId')).toBe(false)
    expect(params(input).has('accountId')).toBe(false)
    expect(params(input).has('sector')).toBe(false)
  })
  it('연결된 실전계좌만 사용하고 계좌를 고를 수 없을 때 보유 요청을 막는다', () => {
    const active = { environment: 'REAL', status: 'CONNECTED' }
    expect(connectedAccounts([
      { ...active, accountId: 3 }, { ...active, accountId: 8 }, { ...active, accountId: 0 },
      { ...active, accountId: 4, status: 'DISCONNECTED' }, { ...active, accountId: 5, environment: 'MOCK' },
    ])).toEqual([3, 8])
    expect(connectedAccounts([])).toEqual([])
    for (const accountId of [undefined, 0, -1, 1.2, NaN]) {
      expect(() => listPath({ ...filters, scope: '보유', accountId })).toThrow('계좌')
    }
  })
  it('목록의 전체 업종과 빈 목록 경고를 읽고 일반적인 검색 결과 없음과 구별한다', () => {
    const data = { items: [], stocks: [], total: 0, nextCursor: null, sectors: ['금융', '전자'], warnings: ['EMPTY_HOLDINGS'] }
    expect(feedOf(data).sectors).toEqual(['금융', '전자'])
    expect(emptyMessage(feedOf(data).warnings)).toContain('보유 종목')
    expect(emptyMessage(['EMPTY_WATCHLIST'])).toContain('관심 종목')
    expect(emptyMessage([])).toContain('조회 조건')
    expect(() => feedOf({ ...data, sectors: [null] })).toThrow()
    expect(() => feedOf({ ...data, warnings: 'EMPTY_HOLDINGS' })).toThrow()
  })
  it('보유 필터의 계좌 오류를 상세 문서 오류나 빈 목록으로 안내하지 않는다', () => {
    const path = listPath({ ...filters, scope: '보유', accountId: 1 })
    expect(message(404, path)).toContain('계좌')
    expect(message(404, '/api/briefing/news/DART%3A1?version=1')).toContain('문서')
    expect(message(503, path)).toContain('보유 종목')
    expect(message(503, listPath({ ...filters, scope: '관심' }))).toContain('관심 종목')
  })
  it('경로에 원문 식별자를 인코딩하고 조회한 버전이 다르면 표시하지 않는다', () => {
    const row: Article = { id: 'DART:1?x', version: 2, date: '2026-12-30', time: null, kind: '공시',
      symbols: [], originalId: null, source: 'DART', title: '', url: null }
    expect(detailPath(row)).toBe('/api/briefing/news/DART%3A1%3Fx?version=2')
    expect(() => itemOf({ item: { ...row, version: 1 } }, row)).toThrow()
    expect(itemOf({ item: row }, row)).toBe(row)
    expect(() => feedOf({ items: [row] })).toThrow()
    const old = { items: [row], stocks: [], total: 1, sectors: [], warnings: [] }
    expect(() => feedOf(old, { ...filters, scope: '관심' })).toThrow('필터')
    expect(feedOf(old, filters).total).toBe(1)
  })
  it('원문은 외부 웹 링크만 연다', () => {
    expect(originalLink('https://example.org/report')).toBe('https://example.org/report')
    for (const url of [null, '/api', 'javascript:alert(1)', 'data:text/plain,test', 'https://x@y.example']) {
      expect(originalLink(url)).toBeNull()
    }
  })
})

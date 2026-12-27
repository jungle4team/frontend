import { describe, expect, it } from 'vitest'
import { closingSummary, FIRST_FILTER, filterNews, formatEok, josa, rankIssues, signedEok } from './feed'
import { EVENTS, FLOWS, INDEXES, ISSUES, LAST_DAY, NEWS, SECTOR_NOTE } from './mock'

const STOCKS: Record<string, { name: string; sector: string }> = {
  '005930': { name: '삼성전자', sector: '반도체' },
  '105560': { name: 'KB금융', sector: '금융' },
}
const ctx = { lookup: (symbol: string) => STOCKS[symbol], held: ['105560'], watched: ['005930'], lastDay: LAST_DAY }
const find = (change: Partial<typeof FIRST_FILTER>) => filterNews(NEWS, { ...FIRST_FILTER, ...change }, ctx)

describe('뉴스·공시 거르기', () => {
  it('처음에는 모두를 최근 것부터 보여 준다', () => {
    const all = find({})
    expect(all).toHaveLength(NEWS.length)
    expect(all.map((item) => `${item.date} ${item.time}`)).toEqual([...all.map((item) => `${item.date} ${item.time}`)].sort().reverse())
    expect(find({ oldestFirst: true })[0]).toEqual(all[all.length - 1])
  })

  it('종류, 종목, 업종으로 좁힌다', () => {
    expect(find({ kind: '공시' }).every((item) => item.kind === '공시')).toBe(true)
    expect(find({ scope: '보유' }).every((item) => item.symbols.includes('105560'))).toBe(true)
    expect(find({ scope: '관심' }).every((item) => item.symbols.includes('005930'))).toBe(true)
    expect(find({ sector: '금융' }).length).toBeGreaterThan(0)
  })

  it('낱말은 빈칸과 상관없이 찾고, 종목 이름으로도 찾는다', () => {
    expect(find({ query: '삼성 전자' }).length).toBeGreaterThan(0)
    expect(find({ query: 'kb금융 배당' }).map((item) => item.title)).toContain('KB금융 현금·현물배당 결정')
    expect(find({ query: '없는말' })).toEqual([])
  })

  it('기간은 마지막 거래일에서 거꾸로 센다', () => {
    expect(find({ period: 'today' }).every((item) => item.date === LAST_DAY)).toBe(true)
    expect(find({ period: '1w' }).every((item) => item.date >= '2026-12-17')).toBe(true)
    const picked = find({ period: 'custom', from: '2026-12-01', to: '2026-12-10' })
    expect(picked.every((item) => item.date >= '2026-12-01' && item.date <= '2026-12-10')).toBe(true)
  })
})

describe('이슈', () => {
  it('보유 비중이 큰 것이 먼저, 그다음은 기사와 공시가 많은 것', () => {
    const ranked = rankIssues(ISSUES, NEWS, (symbol) => (symbol === '105560' ? 10 : 0))
    expect(ranked[0].id).toBe('bank')
    expect(ranked[1].news.length).toBeGreaterThanOrEqual(ranked[2].news.length)
    expect(ranked.every((issue) => issue.news.length === issue.items.length)).toBe(true)
  })
})

describe('장 마감 요약', () => {
  it('억과 조를 나눠 적는다', () => {
    expect(formatEok(-4120)).toBe('4,120억')
    expect(signedEok(-18503)).toBe('−1.85조')
    expect(signedEok(3280)).toBe('+3,280억')
  })

  it('받침에 맞는 조사를 붙인다', () => {
    expect(josa('2,612.46', '으로/로')).toBe('2,612.46으로')
    expect(josa('3.21', '으로/로')).toBe('3.21로')
    expect(josa('개인', '이/가')).toBe('개인이')
  })

  it('지수와 순매수로 문장을 만든다', () => {
    const text = closingSummary(INDEXES, FLOWS[0].kospi, SECTOR_NOTE).map((line) => line.map((part) => (typeof part === 'string' ? part : part.text)).join(''))
    expect(text[0]).toBe('코스피는 2,612.46으로 0.84% 올랐고, 코스닥은 742.10으로 0.31% 내렸어요.')
    expect(text[1]).toBe('코스피에서 외국인이 3,280억, 기관이 910억 순매수했고, 개인이 4,120억 순매도했어요.')
  })

  it('일정은 가까운 날부터다', () => {
    expect(EVENTS.map((event) => event.date)).toEqual([...EVENTS.map((event) => event.date)].sort())
  })
})

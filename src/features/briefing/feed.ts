// 뉴스·공시 거르기, 이슈 순서, 장 마감 요약처럼 화면과 떨어진 계산
import type { Investors, Issue, MarketIndex, News } from './types'

export type Period = 'all' | 'today' | '1w' | '1m' | '3m' | 'custom'

export type Filter = {
  query: string
  kind: '전체' | '기사' | '공시'
  scope: '전체' | '보유' | '관심'
  /** 비우면 업종 전체 */
  sector: string
  period: Period
  /** 직접 고를 때의 첫날과 마지막 날(YYYY-MM-DD) */
  from: string
  to: string
  oldestFirst: boolean
}

export const FIRST_FILTER: Filter = { query: '', kind: '전체', scope: '전체', sector: '', period: 'all', from: '', to: '', oldestFirst: false }

export type Lookup = (symbol: string) => { name: string; sector: string } | undefined

const DAY = 86_400_000
const BACK: Record<Exclude<Period, 'custom'>, number | null> = { all: null, today: 0, '1w': 7, '1m': 31, '3m': 92 }

export const shiftDate = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10)
export const monthDay = (date: string) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`
export const weekday = (date: string) => '일월화수목금토'[new Date(date).getUTCDay()]

const stamp = (item: News) => `${item.date} ${item.time}`
const newest = (a: News, b: News) => stamp(b).localeCompare(stamp(a))

/** 고른 기간의 첫날과 마지막 날. 비어 있으면 그쪽은 끝이 없다 */
export function dateRange(filter: Filter, lastDay: string): [from: string, to: string] {
  if (filter.period === 'custom') return [filter.from, filter.to]
  const back = BACK[filter.period]
  return [back === null ? '' : shiftDate(lastDay, -back), '']
}

// 제목, 내용, 낸 곳과 종목의 코드·이름·업종을 빈칸 없이 이어 놓고 찾는다
function haystack(item: News, lookup: Lookup) {
  const stocks = item.symbols.flatMap((symbol) => [symbol, lookup(symbol)?.name ?? '', lookup(symbol)?.sector ?? ''])
  return [item.title, item.text, item.source, ...stocks].join('|').toLowerCase().replaceAll(' ', '')
}

export function filterNews(news: News[], filter: Filter, ctx: { lookup: Lookup; held: string[]; watched: string[]; lastDay: string }) {
  const words = filter.query.toLowerCase().split(/\s+/).filter(Boolean)
  const mine = filter.scope === '보유' ? ctx.held : filter.scope === '관심' ? ctx.watched : null
  const [from, to] = dateRange(filter, ctx.lastDay)
  const found = news.filter((item) => {
    if (filter.kind !== '전체' && item.kind !== filter.kind) return false
    if (mine && !item.symbols.some((symbol) => mine.includes(symbol))) return false
    if (filter.sector && !item.symbols.some((symbol) => ctx.lookup(symbol)?.sector === filter.sector)) return false
    if ((from && item.date < from) || (to && item.date > to)) return false
    if (!words.length) return true
    const text = haystack(item, ctx.lookup)
    return words.every((word) => text.includes(word))
  })
  return found.sort(filter.oldestFirst ? (a, b) => newest(b, a) : newest)
}

export type RankedIssue = Issue & {
  news: News[]
  /** 내 총자산에서 이 이슈 종목이 차지하는 비중(%) */
  weight: number
}

/** 보유 비중이 큰 것, 기사와 공시가 많은 것, 새것 순 */
export function rankIssues(issues: Issue[], news: News[], weightOf: (symbol: string) => number): RankedIssue[] {
  const byId = new Map(news.map((item) => [item.id, item]))
  const latest = (issue: RankedIssue) => (issue.news.length ? stamp(issue.news[0]) : '')
  return issues
    .map((issue) => ({
      ...issue,
      news: issue.items.flatMap((id) => byId.get(id) ?? []).sort(newest),
      weight: issue.symbols.reduce((sum, symbol) => sum + weightOf(symbol), 0),
    }))
    .sort((a, b) => b.weight - a.weight || b.news.length - a.news.length || latest(b).localeCompare(latest(a)))
}

/** 억 원 단위 금액. 1조부터는 조로 적는다 */
export function formatEok(value: number) {
  const size = Math.abs(value)
  return size >= 10_000 ? `${(size / 10_000).toFixed(2)}조` : `${size.toLocaleString('ko-KR')}억`
}

export const signedEok = (value: number) => (value > 0 ? '+' : value < 0 ? '−' : '') + formatEok(value)

// 앞말의 받침에 맞춰 조사를 고른다. 숫자는 읽는 소리로 본다(1은 일, 3은 삼)
const DIGIT_FINAL: Record<string, number> = { '0': 21, '1': 8, '3': 16, '6': 1, '7': 8, '8': 8 }
export function josa(word: string, pair: '이/가' | '으로/로') {
  const last = word.slice(-1)
  const code = last.charCodeAt(0)
  const final = code >= 0xac00 && code <= 0xd7a3 ? (code - 0xac00) % 28 : (DIGIT_FINAL[last] ?? 0)
  const [closed, open] = pair.split('/')
  // ㄹ 받침 뒤에는 '로'
  return word + (final && !(pair === '으로/로' && final === 8) ? closed : open)
}

/** 요약 한 줄의 조각. 오르내림 색을 입힐 곳만 tone을 둔다 */
export type Part = string | { text: string; tone: number }

export function closingSummary(indexes: MarketIndex[], kospi: Investors, sectorNote: string): Part[][] {
  const find = (name: string) => indexes.find((index) => index.name === name)!
  const value = (name: string) => find(name).value
  const moved = (name: string): Part[] => {
    const pct = find(name).changePct ?? 0
    return [{ text: `${Math.abs(pct).toFixed(2)}%`, tone: pct }, pct >= 0 ? ' 올랐' : ' 내렸']
  }
  const side = (up: boolean) =>
    Object.entries(kospi)
      .filter(([, amount]) => (up ? amount > 0 : amount < 0))
      .map(([who, amount]) => `${josa(who, '이/가')} ${formatEok(amount)}`)
      .join(', ')
  const trade = [side(true) && `${side(true)} 순매수`, side(false) && `${side(false)} 순매도`].filter(Boolean).join('했고, ')
  return [
    [`코스피는 ${josa(value('코스피'), '으로/로')} `, ...moved('코스피'), `고, 코스닥은 ${josa(value('코스닥'), '으로/로')} `, ...moved('코스닥'), '어요.'],
    [`코스피에서 ${trade}했어요.`],
    [sectorNote],
    [`원/달러 환율은 ${value('원/달러')}원으로 `, ...moved('원/달러'), '고, 나스닥은 ', ...moved('나스닥'), '어요.'],
  ]
}

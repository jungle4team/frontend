// 성과 리포트가 보는 지난 거래와 계산. 화면은 Report.tsx.
// 오늘 체결은 계좌의 주문을 그대로 쓰고, 그보다 앞선 기간은 예시로 지어낸다
import type { Holding, TodayOrder } from '../account/types'
import { dailyBars, STOCKS } from '../stock/mock'
import { COMPANIES } from './company'
import { HOLIDAYS, PAST_UNIVERSE, RECENT_DIVIDENDS } from './mock'

const DAY = 86_400_000
/** 일봉 수. 연간 리포트가 두 해는 나오게 */
const BARS = 750

export type Kind = 'week' | 'month' | 'quarter' | 'year'
export type Book = { holdings: Holding[]; orders: TodayOrder[]; cashKrw: number }
export type Fill = {
  id: string
  day: number
  time: string
  symbol: string
  side: 'buy' | 'sell'
  quantity: number
  price: number
  /** 판 것의 차익(비용을 빼기 전). 산 것은 0 */
  gross: number
  cost: number
}
export type Income = { day: number; amount: number; kind: 'dividend' | 'interest' }
export type History = Book & { days: number[]; fills: Fill[]; incomes: Income[] }
export type Period = { kind: Kind; key: string; start: number; last: number; days: number[]; published: number; done: boolean }

export const iso = (time: number) => new Date(time).toISOString().slice(0, 10)
export const monthDay = (time: number) => `${new Date(time).getUTCMonth() + 1}/${new Date(time).getUTCDate()}`

const openDay = (time: number) => {
  const weekday = new Date(time).getUTCDay()
  return weekday > 0 && weekday < 6 && !HOLIDAYS.includes(iso(time))
}
export const nextOpen = (time: number) => {
  do time += DAY
  while (!openDay(time))
  return time
}

/** t 이하의 마지막 거래일 자리. 없으면 -1 */
export const indexAt = (days: number[], time: number) => {
  let low = 0
  let high = days.length - 1
  let found = -1
  while (low <= high) {
    const middle = (low + high) >> 1
    if (days[middle] <= time) {
      found = middle
      low = middle + 1
    } else high = middle - 1
  }
  return found
}

const cache = new Map<string, number[]>()
export function closes(symbol: string): number[] {
  let found = cache.get(symbol)
  if (!found) cache.set(symbol, (found = dailyBars(symbol, BARS).map((bar) => bar.close)))
  return found
}
const closeAt = (symbol: string, index: number) => {
  const list = closes(symbol)
  return list[Math.max(0, Math.min(list.length - 1, index))]
}

/** 열 때마다 같은 값이 나오는 난수 */
export function seeded(seed: string) {
  let state = 7
  for (const letter of seed) state = (state * 31 + letter.charCodeAt(0)) | 0
  return () => {
    state = (Math.imul(state, 1103515245) + 12345) | 0
    return ((state >>> 8) & 0xffff) / 0xffff
  }
}

/** 수수료 약 0.015%, 팔 때 세금 0.2% */
export const costOf = (side: Fill['side'], amount: number) => Math.round(amount * 0.00015) + (side === 'sell' ? Math.floor(amount * 0.002) : 0)

const two = (value: number) => String(value).padStart(2, '0')

/** 계좌 기록이 시작되기 전의 매매. 사고판 값은 그날의 예시 종가 */
function pastTrades(days: number[], before: number): Fill[] {
  const random = seeded('ana#trade')
  // 넷 중 하나는 장이 열리고 30분 안
  const clock = () => (random() < 0.26 ? `09:${two(Math.floor(random() * 29))}:00` : `${two(9 + Math.floor(random() * 6))}:${two(Math.floor(random() * 60))}:00`)
  const out: Fill[] = []
  for (let i = 60; i < days.length && days[i] < before; i++) {
    if (random() > 0.25) continue // 매주 한 번 남짓 사고판 것으로 침
    const symbol = PAST_UNIVERSE[Math.floor(random() * PAST_UNIVERSE.length)]
    const bought = i - (1 + Math.floor(random() * random() * 50))
    if (bought < 1) continue
    // 산 값보다 5% 아래로 내려간 것의 절반쯤은 그 자리에서 판 것으로 침
    const buy = closeAt(symbol, bought)
    let sold = i
    for (let j = bought + 1; j <= i; j++)
      if (closeAt(symbol, j) <= buy * 0.95) {
        if (random() < 0.5) sold = j
        break
      }
    const sell = closeAt(symbol, sold)
    const quantity = Math.max(1, Math.round((4e5 + random() * 8e5) / buy))
    const boughtAt = clock()
    const soldAt = clock()
    out.push(
      { id: `p${i}b`, day: days[bought], time: boughtAt, symbol, side: 'buy', quantity, price: buy, gross: 0, cost: costOf('buy', buy * quantity) },
      { id: `p${i}s`, day: days[sold], time: soldAt, symbol, side: 'sell', quantity, price: sell, gross: (sell - buy) * quantity, cost: costOf('sell', sell * quantity) },
    )
  }
  return out
}

/** 계좌 주문 가운데 체결된 것 */
function ownTrades({ orders, holdings }: Book): Fill[] {
  return orders
    .filter((order) => order.filledQuantity > 0)
    .map((order) => {
      const side = order.side === 'BUY' ? 'buy' : 'sell'
      const average = holdings.find((holding) => holding.symbol === order.symbol)?.averagePriceKrw
      return {
        id: order.orderNo,
        day: Date.parse(order.orderedAt.slice(0, 10)),
        time: order.orderedAt.slice(11, 19),
        symbol: order.symbol,
        side,
        quantity: order.filledQuantity,
        price: order.orderPriceKrw,
        gross: side === 'sell' && average !== undefined ? (order.orderPriceKrw - average) * order.filledQuantity : 0,
        cost: costOf(side, order.orderPriceKrw * order.filledQuantity),
      }
    })
}

/** 배당은 1·4·7·10월 중순에 한 번씩, 이자는 달마다 들어온다고 친 예시(배당세 15.4%를 뗀 값) */
function incomesOf(book: Book, days: number[], fills: Fill[]): Income[] {
  if (!fills.length) return []
  const first = fills[0].day
  const today = days.at(-1)!
  const recent = today - 120 * DAY
  const out: Income[] = []
  for (const [ago, , quantity, perShare] of RECENT_DIVIDENDS)
    out.push({ day: days[days.length - 1 - ago], amount: Math.floor(quantity * perShare * (1 - 0.154)), kind: 'dividend' })
  for (const holding of book.holdings) {
    const yearly = (COMPANIES[holding.symbol]?.dividend ?? 1) / 100
    if (!yearly) continue
    for (let year = new Date(first).getUTCFullYear(); year <= new Date(today).getUTCFullYear(); year++)
      for (const month of [1, 4, 7, 10]) {
        const day = days[indexAt(days, Date.UTC(year, month - 1, 15)) + 1]
        if (day && day >= first && day < recent) out.push({ day, amount: Math.round(((holding.evaluationAmountKrw * yearly) / 4) * 0.846), kind: 'dividend' })
      }
  }
  for (let i = 1; i < days.length; i++)
    if (days[i] >= first && iso(days[i]).slice(0, 7) !== iso(days[i - 1]).slice(0, 7))
      out.push({ day: days[i], amount: Math.round((book.cashKrw * 0.01) / 12), kind: 'interest' })
  return out.sort((a, b) => a.day - b.day)
}

/** 체결된 주문이 없는 계좌는 지어낸 기록도 없다 */
export function buildHistory(book: Book): History {
  const days = dailyBars(PAST_UNIVERSE[0], BARS).map((bar) => bar.time)
  const own = ownTrades(book)
  const fills = own.length
    ? [...pastTrades(days, Math.min(...own.map((fill) => fill.day))), ...own].sort((a, b) => a.day - b.day || a.time.localeCompare(b.time))
    : []
  return { ...book, days, fills, incomes: incomesOf(book, days, fills) }
}

const monday = (time: number) => iso(time - ((new Date(time).getUTCDay() + 6) % 7) * DAY)
const KEY: Record<Kind, (time: number) => string> = {
  week: monday,
  month: (time) => iso(time).slice(0, 7),
  quarter: (time) => `${iso(time).slice(0, 4)}-${Math.ceil(Number(iso(time).slice(5, 7)) / 3)}`,
  year: (time) => iso(time).slice(0, 4),
}
const KEEP: Record<Kind, number> = { week: 26, month: 24, quarter: 12, year: 3 }

// 예시의 오늘은 장이 마감한 뒤다. 주간은 마지막 거래일 장 마감 뒤에, 나머지는 다음 거래일에 낸다
function period(kind: Kind, key: string, days: number[], today: number): Period {
  let last = days.at(-1)!
  for (let next = nextOpen(last); KEY[kind](next) === key; next = nextOpen(last)) last = next
  const published = kind === 'week' ? last : nextOpen(last)
  return { kind, key, start: days[0], last, days, published, done: published <= today }
}

/** 낸 리포트(오래된 것부터)와 다음에 나올 것 */
export function periods(history: History, kind: Kind): { list: Period[]; next: Period | null } {
  if (!history.fills.length) return { list: [], next: null }
  const from = KEY[kind](history.fills[0].day)
  const groups = new Map<string, number[]>()
  for (const day of history.days) {
    const key = KEY[kind](day)
    if (key < from) continue
    const group = groups.get(key)
    if (group) group.push(day)
    else groups.set(key, [day])
  }
  const today = history.days.at(-1)!
  const all = [...groups].map(([key, days]) => period(kind, key, days, today))
  const after = nextOpen(today)
  return {
    list: all.filter((item) => item.done).slice(-KEEP[kind]),
    next: all.find((item) => !item.done) ?? period(kind, KEY[kind](after), [after], today),
  }
}

/** "12월 4주차", 짧게는 "12/21" */
export function periodLabel({ kind, start, last }: Period, short = false) {
  const date = new Date(last)
  const year = date.getUTCFullYear()
  const month = date.getUTCMonth() + 1
  if (kind === 'week') return short ? monthDay(start) : `${month}월 ${Math.ceil(date.getUTCDate() / 7)}주차`
  if (kind === 'month') return short ? `${month}월` : `${year}년 ${month}월`
  if (kind === 'quarter') return `${short ? String(year).slice(2) : year}년 ${Math.ceil(month / 3)}분기`
  return `${year}년`
}

const sum = <T>(list: T[], value: (item: T) => number) => list.reduce((total, item) => total + value(item), 0)

/** 투자금: 지금 가진 종목의 산 값 */
export const invested = ({ holdings }: Book) => sum(holdings, (holding) => holding.averagePriceKrw * holding.quantity)

export function stats(history: History, start: number, last: number) {
  const end = nextOpen(last) // 쉬는 날에 생긴 기록도 그 기간에 셈
  const fills = history.fills.filter((fill) => fill.day >= start && fill.day < end)
  const incomes = history.incomes.filter((income) => income.day >= start && income.day < end)
  const sells = fills.filter((fill) => fill.side === 'sell')
  const realized = sum(sells, (fill) => fill.gross)
  const cost = sum(fills, (fill) => fill.cost)
  const dividend = sum(incomes.filter((income) => income.kind === 'dividend'), (income) => income.amount)
  const interest = sum(incomes.filter((income) => income.kind === 'interest'), (income) => income.amount)
  const confirmed = realized + dividend + interest - cost
  return {
    fills,
    sells,
    realized,
    cost,
    dividend,
    interest,
    confirmed,
    rate: (confirmed / (invested(history) || 1)) * 100,
    win: sells.length ? (sells.filter((fill) => fill.gross > 0).length / sells.length) * 100 : null,
    count: new Set(fills.map((fill) => fill.id)).size,
  }
}
export type Stats = ReturnType<typeof stats>

/** 지금 가진 수량을 그때도 갖고 있었다고 친 평가손익 변화까지 */
export function change(history: History, start: number, last: number) {
  const from = Math.max(0, indexAt(history.days, start) - 1)
  const to = indexAt(history.days, last)
  const unrealized = sum(history.holdings, (holding) => holding.quantity * (closeAt(holding.symbol, to) - closeAt(holding.symbol, from)))
  return { ...stats(history, start, last), unrealized }
}

export type Step = { name: string; pnl: number; count: number; sold: boolean; bought: boolean; cumulative: number; cumulativeKrw: number }

/** 선과 달력의 칸. 주간·월간은 거래일마다, 분기·연간은 달마다 */
export function steps(history: History, { kind, days }: Period): Step[] {
  const parts =
    kind === 'week' || kind === 'month'
      ? days.map((day) => [day, day, monthDay(day)] as const)
      : [...new Set(days.map((day) => iso(day).slice(0, 7)))].map((month) => {
          const inside = days.filter((day) => iso(day).startsWith(month))
          return [inside[0], inside.at(-1)!, `${Number(month.slice(5))}월`] as const
        })
  const base = invested(history) || 1
  let total = 0
  return parts.map(([start, last, name]) => {
    const part = stats(history, start, last)
    total += part.confirmed
    return { name, pnl: part.confirmed, count: part.count, sold: part.sells.length > 0, bought: part.fills.length > 0, cumulative: (total / base) * 100, cumulativeKrw: total }
  })
}

export type Gain = { name: string; value: number }

/** 종목별 실현손익(비용을 뺀 값), 많이 번 것부터 */
export function byStock(fills: Fill[]): (Gain & { symbol: string; sector: string })[] {
  const totals = new Map<string, number>()
  for (const fill of fills) if (fill.side === 'sell') totals.set(fill.symbol, (totals.get(fill.symbol) ?? 0) + fill.gross - fill.cost)
  return [...totals]
    .map(([symbol, value]) => {
      const stock = STOCKS.find((item) => item.symbol === symbol)
      return { symbol, name: stock?.name ?? symbol, sector: stock?.sector ?? '기타', value }
    })
    .sort((a, b) => b.value - a.value)
}

export function bySector(list: ReturnType<typeof byStock>): Gain[] {
  const totals = new Map<string, number>()
  for (const item of list) totals.set(item.sector, (totals.get(item.sector) ?? 0) + item.value)
  return [...totals].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
}

/** 실제로 출렁인 기록: 최근 60거래일. 안 판 종목도 넣는다 */
export function swing(history: History, lossLimit: number) {
  const { days, holdings, cashKrw, fills } = history
  const from = Math.max(1, days.length - 60)
  const equity = (i: number) => cashKrw + sum(holdings, (holding) => holding.quantity * closeAt(holding.symbol, i))
  let before = equity(from)
  let peak = before
  let drawdown = 0
  let worst = 0
  let worstDay = days[from]
  const returns: number[] = []
  for (let i = from + 1; i < days.length; i++) {
    const now = equity(i)
    peak = Math.max(peak, now)
    drawdown = Math.min(drawdown, now / peak - 1)
    if (now - before < worst) {
      worst = now - before
      worstDay = days[i]
    }
    returns.push(now / before - 1)
    before = now
  }
  const losses = new Map<number, number>()
  for (const fill of fills)
    if (fill.day >= days[from] && fill.side === 'sell' && fill.gross < 0) losses.set(fill.day, (losses.get(fill.day) ?? 0) - fill.gross)
  const mean = sum(returns, (value) => value) / (returns.length || 1)
  const spread = Math.sqrt(sum(returns, (value) => (value - mean) ** 2) / (returns.length || 1))
  const daily = [...losses.values()]
  return {
    drawdown: drawdown * 100,
    worst,
    worstDay,
    hit: daily.filter((value) => value >= lossLimit).length,
    near: daily.filter((value) => value >= lossLimit * 0.8 && value < lossLimit).length,
    volatility: spread * 100,
    from: days[from],
    to: days.at(-1)!,
  }
}

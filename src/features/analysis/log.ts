// 행동 로그: 살 때 본 화면, 살 때의 등락, 조회 기록. 본 화면과 등락률은 지어낸 예시이고
// 조회 기록만 이 브라우저에서 실제로 연 종목이 더해진다. 화면은 ActionLog.tsx
import { STOCKS } from '../stock/mock'
import { closes, indexAt, iso, seeded, type Fill, type History } from './history'
import { SEEN_VIEWS } from './mock'
import { GOALS, type Reasons } from './reasons'
import { sectorOf } from './risk'
import { asRecord, createStore } from './store'

export type Screen = 'chart' | 'book' | 'news' | 'fin' | 'file' | 'ai'
export const SCREEN_NAMES: Record<Screen, string> = { chart: '차트', book: '호가', news: '뉴스', fin: '재무', file: '공시', ai: 'AI 분석' }

export type RecordKind = 'views' | 'screens' | 'surge' | 'why'
export const RECORDS: [kind: RecordKind, label: string][] = [
  ['views', '종목·섹터 조회'],
  ['screens', '주문 전에 본 화면'],
  ['surge', '급등락 때 접속·주문'],
  ['why', '적어 둔 매수 이유'],
]

export type Buy = {
  day: number
  time: string
  symbol: string
  price: number
  /** 살 때 그 종목의 당일 등락률(%) */
  change: number
  /** 주문 직전 1시간에 본 화면 */
  near: Record<Screen, boolean>
  /** 주문 7일 전부터 1시간 전까지 본 화면 */
  far: Record<Screen, boolean>
  seenFinance: boolean
  /** 들고 있은 거래일 수. 안 판 것은 오늘까지 */
  held: number
  sold: boolean
  profit: number | null
  /** 산 뒤 5·20거래일 동안 코스피보다 더 오른 폭(%p). 아직 날이 안 찼으면 null */
  after5: number | null
  after20: number | null
  goal: string
}

let marketCache: number[] | null = null
/** 코스피 지수 대신 코스피 종목의 평균으로 만든 예시 지수 */
export function marketIndex(): number[] {
  if (!marketCache) {
    const lists = STOCKS.filter((stock) => stock.market === 'KOSPI').map((stock) => closes(stock.symbol))
    marketCache = lists[0].map((_, i) => lists.reduce((sum, list) => sum + list[i] / list[0], 0) / lists.length)
  }
  return marketCache
}

/** 산 것과 짝이 되는 판 것. 지어낸 지난 매매는 번호로, 내 주문은 같은 종목의 첫 매도로 */
function sellOf(fills: Fill[], buy: Fill, used: Set<Fill>): Fill | undefined {
  const pair = /^p\d+b$/.test(buy.id) ? buy.id.replace(/b$/, 's') : null
  const sell = pair ? fills.find((fill) => fill.id === pair) : fills.find((fill) => fill.side === 'sell' && fill.symbol === buy.symbol && fill.day >= buy.day && !used.has(fill))
  if (sell) used.add(sell)
  return sell
}

export function buysOf({ days, fills }: History, reasons: Reasons['list']): Buy[] {
  const index = marketIndex()
  const used = new Set<Fill>()
  const out: Buy[] = []
  for (const fill of fills) {
    if (fill.side !== 'buy') continue
    const i = indexAt(days, fill.day)
    if (i < 1) continue
    const random = seeded(`buy#${fill.symbol}#${iso(fill.day)}#${fill.id}`)
    const chance = (p: number) => random() < p
    const near = { chart: chance(0.92), book: chance(0.85), news: chance(0.47), fin: chance(0.04), file: chance(0.04), ai: chance(0.61) }
    const far = { chart: chance(0.55), book: chance(0.3), news: chance(0.71), fin: chance(0.09), file: chance(0.08), ai: chance(0.38) }
    const u = random()
    const change = u < 0.03 ? -5 - random() * 3 : u < 0.13 ? -2 - random() * 3 : u < 0.6 ? (random() - 0.5) * 4 : u < 0.87 ? 2 + random() * 3 : 5 + random() * 7
    const sell = sellOf(fills, fill, used)
    const held = (sell ? indexAt(days, sell.day) : days.length - 1) - i
    const list = closes(fill.symbol)
    const later = (k: number) => (i + k < days.length ? ((list[i + k] / list[i] - 1) - (index[i + k] / index[i] - 1)) * 100 : null)
    out.push({
      day: fill.day,
      time: fill.time,
      symbol: fill.symbol,
      price: fill.price,
      change,
      near,
      far,
      seenFinance: near.fin || near.file || far.fin || far.file,
      held,
      sold: !!sell,
      profit: sell ? sell.gross : null,
      after5: later(5),
      after20: later(20),
      goal: reasons[fill.symbol]?.goal ?? GOALS[Math.floor(random() * GOALS.length)],
    })
  }
  return out.reverse()
}

export function median(values: number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

/** 손절 기준: 산 값보다 stop% 아래로 내려간 적이 있는 매수 가운데, 그날이나 다음 거래일에 판 것 */
export function stopKept(days: number[], buys: Buy[], stop: number) {
  let hit = 0
  let kept = 0
  for (const buy of buys) {
    const start = indexAt(days, buy.day)
    const end = start + buy.held
    const list = closes(buy.symbol)
    for (let i = start + 1; i <= end; i++)
      if (list[i] <= buy.price * (1 - stop / 100)) {
        hit++
        if (buy.sold && end - i <= 1) kept++
        break
      }
  }
  return { hit, kept }
}

/** 최근 60거래일 가운데 시장이 가장 크게 움직인 여섯 날을 '코스피 급등락일'로 친 예시 */
export function visits() {
  const index = marketIndex()
  const moves = index.slice(-60).map((value, i) => Math.abs(value / index[index.length - 61 + i] - 1))
  const cut = [...moves].sort((a, b) => b - a)[5]
  const random = seeded('visit#1')
  const total = [0, 0]
  const count = [0, 0]
  for (const move of moves) {
    const big = move >= cut ? 1 : 0
    total[big] += 3 + Math.floor(random() * 3) + (big ? 7 : 0)
    count[big]++
  }
  return { usual: count[0] ? total[0] / count[0] : 0, big: count[1] ? total[1] / count[1] : 0 }
}

/** 최근 석 달의 예시 조회 수에 이 브라우저에서 연 것을 더해, 많이 본 순서로 */
export function viewCounts(opened: { symbol: string }[]) {
  const counts = new Map(Object.entries(SEEN_VIEWS))
  for (const view of opened) counts.set(view.symbol, (counts.get(view.symbol) ?? 0) + 1)
  return [...counts]
    .map(([symbol, count]) => ({ symbol, count, name: STOCKS.find((stock) => stock.symbol === symbol)?.name ?? symbol, sector: sectorOf(symbol) }))
    .sort((a, b) => b.count - a.count)
}

const STYLES = {
  hunter: { name: '이슈 사냥꾼', line: '소식이 나오면 빠르게 들어가고, 며칠에서 몇 주 지켜봐요.', who: '조지 소로스', fact: '1992년 영국 파운드가 떨어질 것에 걸어 크게 번 펀드매니저예요.', diff: '소로스의 그 거래는 주식이 아니라 통화였어요.' },
  patient: { name: '오래 기다리는 투자', line: '한 번 사면 오래 지켜봐요.', who: '워런 버핏', fact: '좋은 회사를 오래 갖고 있는 것으로 알려진 투자자예요.', diff: '버핏은 살 때 재무를 먼저 읽는 것으로 알려져 있어요.' },
  dividend: { name: '배당 모으기', line: '배당을 보고 사는 일이 많아요.', who: '존 템플턴', fact: '싸게 사서 오래 갖는 방식으로 알려진 투자자예요.', diff: '템플턴은 여러 나라에 나눠 투자했어요.' },
  careful: { name: '살피며 고르는 투자', line: '사기 전에 여러 화면을 오가며 살펴봐요.', who: '피터 린치', fact: '아는 회사를 직접 살펴보고 고르는 것으로 알려진 펀드매니저예요.', diff: '린치는 살 때마다 회사의 이익을 확인했어요.' },
}

/** 보유 기간과 본 화면으로 가른 투자 성향. 매수가 세 번보다 적으면 모른다 */
export function styleOf(buys: Buy[]) {
  if (buys.length < 3) return null
  const share = (test: (buy: Buy) => boolean) => buys.filter(test).length / buys.length
  const hold = median(buys.filter((buy) => buy.sold).map((buy) => buy.held)) ?? 0
  const news = share((buy) => buy.near.news || buy.far.news)
  const finance = share((buy) => buy.seenFinance)
  const dividend = share((buy) => buy.goal === '배당 수익')
  const style = hold <= 12 && news >= 0.5 ? STYLES.hunter : hold >= 40 ? STYLES.patient : dividend >= 0.35 ? STYLES.dividend : STYLES.careful
  return { ...style, hold, news: news * 100, finance: finance * 100, total: buys.length }
}

export type Records = {
  on: Record<RecordKind, boolean>
  /** 이 브라우저에서 종목을 연 기록(최근 것부터) */
  views: { symbol: string; time: number }[]
  /** 쌓인 기록을 지운 때. 그 전 것은 다시 보여 주지 않는다 */
  clearedAt: number | null
  /** 손절 기준(%) */
  stop: number
}

export function parseRecords(saved: unknown): Records {
  const value = asRecord(saved)
  const on = asRecord(value.on)
  return {
    on: { views: on.views !== false, screens: on.screens !== false, surge: on.surge !== false, why: on.why !== false },
    views: (Array.isArray(value.views) ? value.views : []).flatMap((item) => {
      const { symbol, time } = asRecord(item)
      return typeof symbol === 'string' && typeof time === 'number' ? [{ symbol, time }] : []
    }),
    clearedAt: typeof value.clearedAt === 'number' ? value.clearedAt : null,
    stop: typeof value.stop === 'number' && value.stop >= 1 && value.stop <= 50 ? value.stop : 5,
  }
}

const store = createStore('jay.records', parseRecords)

export const useRecords = store.use
export const records = store.get

/** 종목 화면을 열 때 남긴다. 1분 안에 같은 종목을 다시 연 것은 한 번으로 친다 */
export function recordView(symbol: string, now = Date.now()) {
  const current = store.get()
  if (!current.on.views) return
  const last = current.views[0]
  if (last?.symbol === symbol && now - last.time < 60_000) return
  store.set({ ...current, views: [{ symbol, time: now }, ...current.views].slice(0, 100) })
}

export const setRecording = (kind: RecordKind, on: boolean) => store.set({ ...store.get(), on: { ...store.get().on, [kind]: on } })
export const clearRecords = (now = Date.now()) => store.set({ ...store.get(), views: [], clearedAt: now })
export const setStop = (stop: number) => store.set({ ...store.get(), stop })

// 지금 계좌의 구성과 위험 계산. 위험 계수와 회사 자료는 예시이고, 실제 서비스는 최근 1년 주가로 계산한다
import type { Balance } from '../account/types'
import { STOCKS } from '../stock/mock'
import { COMPANIES } from './company'
import { seeded } from './history'
import { RISK } from './mock'
import type { Limits } from './prefs'

const MARKET_VOL = 16

export const sectorOf = (symbol: string) => STOCKS.find((stock) => stock.symbol === symbol)?.sector ?? '기타'

/** [코스피 대비 베타, 연 변동성 %] */
export function coef(symbol: string): [beta: number, volatility: number] {
  const known = RISK[symbol]
  if (known) return known
  const random = seeded(`${symbol}#risk`)
  return [Number((0.5 + random()).toFixed(2)), Math.round(18 + random() * 28)]
}

export function correlation(a: string, b: string) {
  if (a === b) return 1
  const [betaA, volA] = coef(a)
  const [betaB, volB] = coef(b)
  const shared = sectorOf(a) === sectorOf(b) ? 0.24 : 0
  return Math.max(-0.2, Math.min(0.92, (betaA * betaB * MARKET_VOL * MARKET_VOL) / (volA * volB) + shared))
}

const sum = <T>(list: T[], value: (item: T, i: number) => number) => list.reduce((total, item, i) => total + value(item, i), 0)

/** items는 주식, total은 현금까지 더한 총자산 */
export function measure(items: { symbol: string; value: number }[], total: number) {
  const list = items
    .filter((item) => item.value > 0)
    .map(({ symbol, value }) => ({ symbol, weight: value / total, volatility: coef(symbol)[1] / 100, beta: coef(symbol)[0] }))
  const covariance = (x: (typeof list)[number], y: (typeof list)[number]) => correlation(x.symbol, y.symbol) * x.volatility * y.volatility
  const marginal = list.map((x) => sum(list, (y) => y.weight * covariance(x, y)))
  const variance = sum(list, (x, i) => x.weight * marginal[i])
  const spread = Math.sqrt(Math.max(0, variance))
  /** 종목마다 계좌 전체 흔들림에서 차지하는 몫(%) */
  const contribution = Object.fromEntries(list.map((x, i) => [x.symbol, variance ? ((x.weight * marginal[i]) / variance) * 100 : 0]))
  // 주식만 놓고 본 비중
  const stockWeight = sum(list, (x) => x.weight) || 1
  const within = list.map((x) => x.weight / stockWeight)
  const own = sum(list, (x, i) => sum(list, (y, j) => within[i] * within[j] * covariance(x, y)))
  const weighted = sum(list, (x, i) => within[i] * x.volatility)
  return {
    volatility: spread * 100,
    valueAtRisk: ((1.65 * spread) / Math.sqrt(252)) * total,
    beta: sum(list, (x) => x.weight * x.beta),
    contribution,
    /** 비중만 본 종목 수와, 같이 움직이는 정도까지 본 종목 수 */
    byWeight: within.length ? 1 / sum(within, (value) => value * value) : 0,
    byMovement: own ? (weighted * weighted) / own : 0,
    weightedVolatility: weighted * 100,
    stockVolatility: Math.sqrt(own) * 100,
  }
}

export type Position = { symbol: string; name: string; sector: string; value: number }

/** 업종끼리 묶어 큰 것부터 */
export function groupBySector<T extends Position>(rows: T[], total: number, contribution: Record<string, number> = {}) {
  const groups = new Map<string, { name: string; value: number; contribution: number; list: T[] }>()
  for (const row of rows) {
    let group = groups.get(row.sector)
    if (!group) groups.set(row.sector, (group = { name: row.sector, value: 0, contribution: 0, list: [] }))
    group.value += row.value
    group.contribution += contribution[row.symbol] ?? 0
    group.list.push(row)
  }
  return [...groups.values()].map((group) => ({ ...group, weight: (group.value / total) * 100 })).sort((a, b) => b.value - a.value)
}

const one = (value: number) => `${value.toFixed(1)}%`

/** 내 기준 세 가지 */
export function checkRules(rows: Position[], cash: number, total: number, limits: Limits) {
  const top = [...rows].sort((a, b) => b.value - a.value)[0]
  const sector = groupBySector(rows, total)[0]
  const cashWeight = (cash / total) * 100
  return [
    { key: 'weight' as const, label: '한 종목 최대 비중', now: top ? `${top.name} ${one((top.value / total) * 100)}` : '–', ok: !top || (top.value / total) * 100 <= limits.weight, unit: '이하' },
    { key: 'sector' as const, label: '한 업종 최대 비중', now: sector ? `${sector.name} ${one(sector.weight)}` : '–', ok: !sector || sector.weight <= limits.sector, unit: '이하' },
    { key: 'cash' as const, label: '현금 최소 비중', now: `원화 ${one(cashWeight)}`, ok: cashWeight >= limits.cash, unit: '이상' },
  ].map((rule) => ({ ...rule, limit: limits[rule.key] }))
}

/** 종목 하나의 계산값. 회사 자료가 없으면 null */
export function indicators(symbol: string, price: number) {
  const company = COMPANIES[symbol]
  if (!company) return null
  const cap = price * company.shares
  const [salesBefore, sales] = company.sales
  const [opBefore, op] = company.op
  const work = op + company.dep
  const grow = (before: number, now: number) => (before > 0 ? (now / before - 1) * 100 : null)
  return {
    per: company.net > 0 ? cap / company.net : null,
    pbr: company.equity ? cap / company.equity : null,
    evEbitda: work > 0 ? (cap + company.debt) / work : null,
    margin: sales ? (op / sales) * 100 : null,
    salesGrowth: grow(salesBefore, sales),
    opGrowth: grow(opBefore, op),
    dividend: company.dividend,
  }
}

/** 재무 건강: 영업이익이 이자비용보다 적음, 순손실, 흑자인데 영업현금흐름이 음수. 이자비용은 차입금의 4.5%로 친 예시 */
export function health(symbol: string) {
  const company = COMPANIES[symbol]
  if (!company) return null
  const { net, cfo, debt } = company
  const op = company.op[1]
  const interest = Math.max(0, debt) * 0.045
  const bad: string[] = []
  if (op < interest) bad.push('영업이익이 이자비용보다 적어요')
  if (net < 0) bad.push('순손실이 났어요')
  if (net > 0 && cfo < 0) bad.push('흑자인데 영업현금흐름이 마이너스예요')
  return { bad, watch: !bad.length && net > 0 && cfo < net * 0.7, op, net, cfo, interest }
}

/** 점검 화면의 여러 칸이 함께 쓰는 값. 가진 종목이 없으면 null */
export function basisOf({ holdings, totalAssetsKrw: total, d2EstimatedDepositKrw: cash }: Balance, limits: Limits) {
  if (!holdings.length) return null
  const rows = holdings
    .map((holding) => ({
      symbol: holding.symbol,
      name: holding.name,
      sector: sectorOf(holding.symbol),
      value: holding.evaluationAmountKrw,
      price: holding.currentPriceKrw,
      quantity: holding.quantity,
      day: holding.dayChangePct,
    }))
    .sort((a, b) => b.value - a.value)
  const risk = measure(rows, total)
  const sectors = groupBySector(rows, total, risk.contribution)
  return {
    rows,
    total,
    cash,
    stock: sum(rows, (row) => row.value),
    risk,
    sectors,
    rules: checkRules(rows, cash, total, limits),
    topRisk: [...sectors].sort((a, b) => b.contribution - a.contribution)[0],
  }
}
export type Basis = NonNullable<ReturnType<typeof basisOf>>
export type Row = Basis['rows'][number]

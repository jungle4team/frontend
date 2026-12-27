// 조건검색의 조건, 조건 묶음, 저장
import type { Row, SortKey } from './rank'

export type CondKey = 'cap' | 'chg' | 'tv' | 'per' | 'pbr' | 'div' | 'fo' | 'rsi' | 'ma20' | 'hi52'
export type Direction = '이상' | '이하'
/** 적는 중인 값도 그대로 담으려고 글자로 둔다 */
export type Condition = { key: CondKey; dir: Direction; text: string }

type Definition = {
  label: string
  unit: string
  dir: Direction
  value: number
  /** 조건을 넣으면 표에 보이는 칸 */
  column: Exclude<SortKey, 'name'>
  of: (row: Row) => number | null
}

export const CONDITIONS: Record<CondKey, Definition> = {
  cap: { label: '시가총액', unit: '조', dir: '이상', value: 10, column: 'capEok', of: (row) => row.capEok / 1e4 },
  chg: { label: '등락률', unit: '%', dir: '이상', value: 3, column: 'changePct', of: (row) => row.changePct },
  tv: { label: '거래대금', unit: '억', dir: '이상', value: 300, column: 'valueEok', of: (row) => row.valueEok },
  per: { label: 'PER', unit: '배', dir: '이하', value: 12, column: 'per', of: (row) => row.per },
  pbr: { label: 'PBR', unit: '배', dir: '이하', value: 1.2, column: 'pbr', of: (row) => row.pbr },
  div: { label: '배당수익률', unit: '%', dir: '이상', value: 3, column: 'dividendPct', of: (row) => row.dividendPct },
  fo: { label: '외국인 순매수', unit: '억', dir: '이상', value: 0, column: 'foreignEok', of: (row) => row.foreignEok },
  rsi: { label: 'RSI', unit: '', dir: '이하', value: 35, column: 'rsi', of: (row) => row.rsi },
  ma20: { label: '20일선 대비', unit: '%', dir: '이상', value: 100, column: 'ma20Pct', of: (row) => row.ma20Pct },
  hi52: { label: '52주 최고 대비', unit: '%', dir: '이상', value: 95, column: 'high52Pct', of: (row) => row.high52Pct },
}

export const condition = (key: CondKey, dir = CONDITIONS[key].dir, value = CONDITIONS[key].value): Condition => ({ key, dir, text: String(value) })

/** 비었거나 숫자가 아니면 NaN. 그런 조건은 맞는 종목이 없다 */
export function numberOf(text: string): number {
  const plain = text.replace(/,/g, '').replace('−', '-').trim()
  return plain === '' ? NaN : Number(plain)
}

export function passes(row: Row, conditions: Condition[], any: boolean): boolean {
  if (conditions.length === 0) return true
  const test = ({ key, dir, text }: Condition) => {
    const value = CONDITIONS[key].of(row)
    const limit = numberOf(text)
    if (value === null || !Number.isFinite(limit)) return false
    return dir === '이상' ? value >= limit : value <= limit
  }
  return any ? conditions.some(test) : conditions.every(test)
}

export const PRESETS: { name: string; conditions: Condition[] }[] = [
  { name: 'PER·PBR 낮음', conditions: [condition('per'), condition('pbr')] },
  { name: '배당 3.5% 이상', conditions: [condition('div', '이상', 3.5)] },
  { name: '외국인이 사는 대형주', conditions: [condition('cap'), condition('fo')] },
  { name: 'RSI 35 이하', conditions: [condition('rsi')] },
  { name: '52주 최고 근처', conditions: [condition('hi52')] },
  { name: '거래 터진 급등주', conditions: [condition('chg'), condition('tv')] },
  { name: '20일선 위', conditions: [condition('ma20', '이상', 102), condition('chg', '이상', 0)] },
]

export const sameConditions = (a: Condition[], b: Condition[]) =>
  a.length === b.length && a.every((c, i) => c.key === b[i].key && c.dir === b[i].dir && numberOf(c.text) === numberOf(b[i].text))

export type Saved = { name: string; conditions: Condition[]; any: boolean }

const KEY = 'jay.screens'
const MAX = 5

const isCondition = (value: unknown): value is Condition => {
  const c = value as Condition | null
  return !!c && c.key in CONDITIONS && (c.dir === '이상' || c.dir === '이하') && typeof c.text === 'string'
}

// 저장한 값이 깨졌거나 저장소를 못 쓰면 빈 목록
export function loadSaved(): Saved[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(list)) return []
    return (list as Saved[]).filter((s) => typeof s?.name === 'string' && Array.isArray(s.conditions) && s.conditions.every(isCondition))
  } catch {
    return []
  }
}

export function storeSaved(list: Saved[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // 저장을 못 해도 이번 화면에서는 그대로 쓴다
  }
}

/** 새 조건에 번호를 붙여 뒤에 넣고, 다섯 개가 넘으면 오래된 것부터 뺀다 */
export function addSaved(list: Saved[], conditions: Condition[], any: boolean): Saved[] {
  const number = Math.max(0, ...list.map((s) => Number(s.name.replace(/\D/g, '')) || 0)) + 1
  return [...list, { name: `내 조건 ${number}`, conditions, any }].slice(-MAX)
}

// 분석 탭에서 고른 것: 리포트 종류와 알림, 내 기준 비중
import type { Kind } from './history'
import { asRecord, createStore } from './store'

export type Prefs = { kind: Kind; alerts: Partial<Record<Kind, boolean>> }
/** 내 기준(%). 벗어나도 주문은 막지 않고 표시만 한다 */
export type Limits = { weight: number; sector: number; cash: number }

export const DEFAULT_LIMITS: Limits = { weight: 30, sector: 40, cash: 20 }
const KINDS: Kind[] = ['week', 'month', 'quarter', 'year']

export function parsePrefs(saved: unknown): Prefs {
  const { kind, alerts } = asRecord(saved)
  return { kind: KINDS.includes(kind as Kind) ? (kind as Kind) : 'week', alerts: asRecord(alerts) as Prefs['alerts'] }
}

export function parseLimits(saved: unknown): Limits {
  const value = asRecord(saved)
  const pick = (key: keyof Limits) => {
    const number = value[key]
    return typeof number === 'number' && number >= 0 && number <= 100 ? number : DEFAULT_LIMITS[key]
  }
  return { weight: pick('weight'), sector: pick('sector'), cash: pick('cash') }
}

const prefs = createStore('jay.analysis', parsePrefs)
const limits = createStore('jay.limits', parseLimits)

export const usePrefs = prefs.use
export const setPrefs = (next: Partial<Prefs>) => prefs.set({ ...prefs.get(), ...next })
export const useLimits = limits.use
export const setLimit = (key: keyof Limits, value: number) => limits.set({ ...limits.get(), [key]: value })

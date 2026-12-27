// 차트에 켠 지표. 브라우저에 남겨 다음에도 같은 모습으로 연다
import { createStore } from '../../shared/store'
import type { ExtraKey } from './extras'
import type { IndicatorKey } from './types'

export type ChartSettings = { on: IndicatorKey[]; extras: ExtraKey[]; mas: number[] }

export const DEFAULT_SETTINGS: ChartSettings = { on: ['ma', 'vol'], extras: [], mas: [5, 20, 60] }

type Item = { name: string; note?: string } & ({ key: IndicatorKey } | { extra: ExtraKey })

export const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: '추세',
    items: [
      { key: 'ma', name: '이동평균선' },
      { key: 'ichimoku', name: '일목균형표', note: '9, 26, 52' },
      { key: 'macd', name: 'MACD', note: '12, 26, 9' },
      { extra: 'env', name: '엔벨로프', note: '20, 5%' },
      { extra: 'sar', name: '파라볼릭 SAR', note: '0.02, 0.2' },
      { extra: 'adx', name: 'ADX', note: '14' },
    ],
  },
  {
    title: '세기',
    items: [
      { key: 'rsi', name: 'RSI', note: '14' },
      { key: 'stoch', name: '스토캐스틱', note: '14, 3, 3' },
      { extra: 'cci', name: 'CCI', note: '20' },
    ],
  },
  {
    title: '흔들림',
    items: [
      { key: 'bb', name: '볼린저밴드', note: '20, 2' },
      { extra: 'atr', name: 'ATR', note: '14' },
    ],
  },
  {
    title: '거래량',
    items: [
      { key: 'vol', name: '거래량' },
      { key: 'vp', name: '매물대', note: '보이는 구간' },
      { key: 'obv', name: 'OBV' },
    ],
  },
]

const ITEMS = GROUPS.flatMap((group) => group.items)
const KEYS = ITEMS.flatMap((item) => ('key' in item ? [item.key] : []))
const EXTRAS = ITEMS.flatMap((item) => ('extra' in item ? [item.extra] : []))

export const isOn = (settings: ChartSettings, item: Item) =>
  'key' in item ? settings.on.includes(item.key) : settings.extras.includes(item.extra)

const put = <T,>(list: T[], value: T, on: boolean) => (on ? [...list.filter((v) => v !== value), value] : list.filter((v) => v !== value))

export const toggle = (settings: ChartSettings, item: Item, on: boolean): ChartSettings =>
  'key' in item ? { ...settings, on: put(settings.on, item.key, on) } : { ...settings, extras: put(settings.extras, item.extra, on) }

/** 쉼표로 적은 이동평균 기간. 2~400일, 다섯 개까지 */
export const parseMas = (text: string) =>
  [...new Set((text.match(/\d+/g) ?? []).map(Number))]
    .filter((n) => n >= 2 && n <= 400)
    .slice(0, 5)
    .sort((a, b) => a - b)

// 이만큼 봉이 있어야 처음 값이 나온다
const NEED: Partial<Record<IndicatorKey | ExtraKey, number>> = { ichimoku: 52, bb: 20, macd: 34, rsi: 15, stoch: 18, env: 20, adx: 28, cci: 20, atr: 14 }

/** 봉이 모자라 못 그리는 지표 이름 */
export function tooFew(bars: number, settings: ChartSettings) {
  const mas = settings.on.includes('ma') ? settings.mas.filter((n) => n > bars).map((n) => `이동평균 ${n}`) : []
  const others = ITEMS.filter((item) => isOn(settings, item) && (NEED['key' in item ? item.key : item.extra] ?? 0) > bars)
  return [...mas, ...others.map((item) => item.name)]
}

const listed = <T,>(value: unknown, allowed: T[], fallback: T[]) =>
  Array.isArray(value) ? allowed.filter((v) => value.includes(v)) : fallback

export function readSettings(saved: string | null): ChartSettings {
  try {
    const value = JSON.parse(saved ?? 'null') as Partial<Record<keyof ChartSettings, unknown>> | null
    const mas = parseMas(String(value?.mas ?? ''))
    return {
      on: listed(value?.on, KEYS, DEFAULT_SETTINGS.on),
      extras: listed(value?.extras, EXTRAS, DEFAULT_SETTINGS.extras),
      mas: mas.length ? mas : DEFAULT_SETTINGS.mas,
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

const KEY = 'jay.chart'

const current = createStore(() => readSettings(typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY)))

export const loadSettings = current.get
export const subscribeSettings = current.subscribe

export function saveSettings(settings: ChartSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings))
  } catch {
    // 저장을 못 해도 이번 화면에서는 그대로 쓴다
  }
  current.set(settings)
}

// 블록 모음: 여러 블록을 자리째로 한 번에 넣는다. 정해 둔 것과 사용자가 저장한 것(내 모음, 내 템플릿)
import { useSyncExternalStore } from 'react'
import { createStore } from '../../shared/store'
import { PRESETS, type Item } from './layout'
import { NAME_LENGTH, readItems } from './tabs'

export type BlockSet = {
  id: string
  name: string
  /** 정해 둔 모음의 설명 */
  about?: string
  items: readonly Item[]
  /** 탭 나누기를 통째로 저장한 것 */
  tpl?: boolean
}

export const SET_MAX = 20
export const kindOf = (set: BlockSet) => (set.tpl ? '내 템플릿' : '내 모음')
const KEY = 'jay.mysets'

const at = (id: string, type: Item['type'], x: number, y: number, w: number, h: number, rest?: Partial<Item>): Item => ({ id, type, x, y, w, h, ...rest })

export const SETS: readonly BlockSet[] = [
  { id: 'trade', name: '차트·호가·주문', about: '매매할 때 쓰는 세 블록', items: [at('chart', 'chart', 0, 0, 28, 16), at('book', 'book', 28, 0, 10, 16), at('order', 'order', 38, 0, 10, 16)] },
  {
    id: 'duo',
    name: '두 종목 비교',
    about: '차트와 호가를 나란히',
    items: [
      at('chart', 'chart', 0, 0, 23, 13, { symbol: '005930' }),
      at('line', 'line', 23, 0, 1, 24, { deco: { dir: 'v' } }),
      at('chart~2', 'chart', 24, 0, 24, 13, { symbol: '000660' }),
      at('book', 'book', 0, 13, 23, 11, { symbol: '005930' }),
      at('book~2', 'book', 24, 13, 24, 11, { symbol: '000660' }),
    ],
  },
  { id: 'open', name: '장 시작 전', about: PRESETS.open.about, items: PRESETS.open.items },
  { id: 'account', name: '내 계좌 모음', about: PRESETS.account.about, items: PRESETS.account.items },
]

/** 저장한 값이 깨졌으면 그 모음만 버린다 */
export function parseSets(text: string | null): BlockSet[] {
  try {
    const value = JSON.parse(text ?? 'null') as Partial<BlockSet>[] | null
    if (!Array.isArray(value)) return []
    return value
      .filter((set) => set && typeof set.id === 'string' && typeof set.name === 'string' && set.name && Array.isArray(set.items))
      .map((set) => ({ id: set.id!, name: set.name!.slice(0, NAME_LENGTH), items: readItems([...set.items!]), ...(set.tpl === true && { tpl: true }) }))
      .filter((set) => set.items.length > 0)
      .slice(0, SET_MAX)
  } catch {
    return []
  }
}

/** 새것이 위로. 가득 차면 가장 오래된 것이 빠진다 */
export const addSet = (list: BlockSet[], set: BlockSet) => [{ ...set, name: set.name.slice(0, NAME_LENGTH) }, ...list].slice(0, SET_MAX)

const saved = () => {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

const store = createStore<BlockSet[]>(() => parseSets(saved()))

function setSets(next: BlockSet[]) {
  store.set(next)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // 저장이 막힌 곳에서는 이 창에서만 남는다
  }
}

export const getSets = store.get
export const useSets = () => useSyncExternalStore(store.subscribe, store.get)

/** 저장하고 그 모음의 번호를 돌려준다 */
export function saveSet(name: string, items: readonly Item[], tpl?: boolean) {
  const id = `u${Date.now().toString(36)}`
  setSets(addSet(getSets(), { id, name, items, ...(tpl && { tpl }) }))
  return id
}

export const dropSet = (id: string) => setSets(getSets().filter((set) => set.id !== id))

// 내 탭 목록. 서버에 저장하게 되기 전까지는 브라우저에 둔다
import { useSyncExternalStore } from 'react'
import { createStore } from '../../shared/store'
import { STOCKS } from '../stock/mock'
import { isDeco, readDeco } from './deco'
import { canGoInside, follows, GX, isBlockType, newPanes, ownable, PANE_COLORS, PANE_MAX, PANE_NAME, type Item, type Panes } from './layout'

export type Tab = {
  id: number
  name: string
  items: Item[]
  /** 탭을 열 때 띄울 종목. 없으면 마지막에 보던 종목 */
  start?: string
}
export type Tabs = {
  list: Tab[]
  current: number
  next: number
  /** 홈에서 종목을 누르면 열 탭. 없으면 상세 창 */
  home?: number
}

export const MAX_TABS = 8
export const NAME_LENGTH = 14
const KEY = 'jay.mytabs'

const EMPTY: Tabs = { list: [], current: 0, next: 1 }

const known = (symbol: unknown): symbol is string => STOCKS.some((stock) => stock.symbol === symbol)

const count = (value: unknown, min: number, max: number) => Number.isInteger(value) && (value as number) >= min && (value as number) <= max

function readItem(value: unknown): Item | null {
  const item = value as Partial<Item> | null
  if (!item || typeof item.id !== 'string' || !isBlockType(item.type)) return null
  if (!count(item.w, 1, GX) || !count(item.x, 0, GX - item.w!) || !count(item.y, 0, 999) || !count(item.h, 1, 999)) return null
  const { id, type, x, y, w, h, frame, symbol, inside } = item as Item
  const deco = isDeco(type) ? readDeco(item.deco) : undefined
  return {
    id,
    type,
    x,
    y,
    w,
    h,
    ...(typeof frame === 'string' && { frame }),
    ...(ownable(type) && known(symbol) && { symbol }),
    ...(deco && { deco }),
    ...(type === 'tabs' && { panes: readPanes(item.panes) }),
    ...(inside && typeof inside.id === 'string' && count(inside.pane, 0, PANE_MAX - 1) && { inside: { id: inside.id, pane: inside.pane } }),
  }
}

function readPanes(value: unknown): Panes {
  const panes = value as Partial<Panes> | null | undefined
  const names = Array.isArray(panes?.names) ? panes.names.filter((name) => typeof name === 'string' && name).slice(0, PANE_MAX) : []
  if (names.length < 2) return newPanes()
  const color = PANE_COLORS.find((each) => each.value && each.value === panes!.color)?.value
  return { names: names.map((name) => name.slice(0, PANE_NAME)), current: count(panes!.current, 0, names.length - 1) ? panes!.current! : 0, ...(color && { color }) }
}

/** 없는 영역에 담긴 블록은 밖으로 꺼낸다 */
export function readItems(values: unknown[]): Item[] {
  const items = values.map(readItem).filter((item) => item !== null)
  for (const item of items) {
    const area = items.find((each) => each.id === item.inside?.id)
    if (item.inside && (!canGoInside(item.type) || !area?.panes || item.inside.pane >= area.panes.names.length)) delete item.inside
  }
  return items
}

/** 저장한 값이 깨졌으면 그 블록이나 탭만 버린다 */
export function parseTabs(text: string | null): Tabs {
  try {
    const value = JSON.parse(text ?? 'null') as Partial<Tabs> | null
    if (!value || !Array.isArray(value.list)) return EMPTY
    const list = value.list
      .filter((tab) => tab && Number.isInteger(tab.id) && typeof tab.name === 'string' && tab.name && Array.isArray(tab.items))
      .slice(0, MAX_TABS)
      .map((tab) => ({ id: tab.id, name: tab.name.slice(0, NAME_LENGTH), items: readItems(tab.items), ...(known(tab.start) && { start: tab.start }) }))
    const current = list.some((tab) => tab.id === value.current) ? value.current! : (list[0]?.id ?? 0)
    const home = list.find((tab) => tab.id === value.home)?.id
    return { list, current, next: Math.max(value.next ?? 1, ...list.map((tab) => tab.id + 1)), ...(home !== undefined && { home }) }
  } catch {
    return EMPTY
  }
}

/** 같은 이름이 있으면 번호를 붙인다. 번호까지 넣어 정한 길이를 넘지 않는다 */
export function freeName(list: Tab[], name: string) {
  let made = name
  for (let n = 2; list.some((tab) => tab.name === made); n++) made = `${name.slice(0, NAME_LENGTH - ` ${n}`.length).trimEnd()} ${n}`
  return made
}

export function addTab(tabs: Tabs, name: string, items: Item[]): Tabs {
  if (tabs.list.length >= MAX_TABS) return tabs
  const tab = { id: tabs.next, name: freeName(tabs.list, name.trim().slice(0, NAME_LENGTH) || '새 탭'), items }
  return { list: [...tabs.list, tab], current: tab.id, next: tabs.next + 1 }
}

export function removeTab(tabs: Tabs, id: number): Tabs {
  const at = tabs.list.findIndex((tab) => tab.id === id)
  if (at < 0) return tabs
  const list = tabs.list.filter((tab) => tab.id !== id)
  const current = tabs.current === id ? (list[Math.max(0, at - 1)]?.id ?? 0) : tabs.current
  return { ...tabs, list, current, home: tabs.home === id ? undefined : tabs.home }
}

export const changeTab = (tabs: Tabs, id: number, change: Partial<Omit<Tab, 'id'>>): Tabs => ({
  ...tabs,
  list: tabs.list.map((tab) => (tab.id === id ? { ...tab, ...change } : tab)),
})

const saved = () => {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

const store = createStore<Tabs>(() => parseTabs(saved()))

export const getTabs = store.get

export function setTabs(next: Tabs) {
  store.set(next)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // 저장을 못 해도 이번 화면에서는 그대로 쓴다
  }
}

/** 이름 바꾸기. 비우면 그대로 두고, 다른 탭과 같으면 번호를 붙인다 */
export function renameTab(tabs: Tabs, id: number, name: string): Tabs {
  const trimmed = name.trim().slice(0, NAME_LENGTH)
  if (!trimmed) return tabs
  return changeTab(tabs, id, { name: freeName(tabs.list.filter((tab) => tab.id !== id), trimmed) })
}

// 배치를 되돌리기 위한 기록. 탭마다 따로 두고 저장하지 않는다
const KEEP = 50
const history = new Map<number, { past: Item[][]; next: Item[][] }>()
const historyOf = (id: number) => history.get(id) ?? history.set(id, { past: [], next: [] }).get(id)!

export const canStep = (id: number) => ({ undo: historyOf(id).past.length > 0, redo: historyOf(id).next.length > 0 })

/** 배치를 바꾸고 앞의 것을 되돌릴 수 있게 남긴다 */
export function commitItems(id: number, items: Item[]) {
  const tabs = getTabs()
  const tab = tabs.list.find((each) => each.id === id)
  if (!tab || JSON.stringify(tab.items) === JSON.stringify(items)) return
  const record = historyOf(id)
  record.past = [...record.past, tab.items].slice(-KEEP)
  record.next = []
  setTabs(changeTab(tabs, id, { items }))
}

export function stepItems(id: number, redo: boolean) {
  const tabs = getTabs()
  const tab = tabs.list.find((each) => each.id === id)
  const record = historyOf(id)
  const items = (redo ? record.next : record.past).pop()
  if (!tab || !items) return
  ;(redo ? record.past : record.next).push(tab.items)
  setTabs(changeTab(tabs, id, { items }))
}

/** 홈에서 열 탭. 따라갈 블록이 없어졌으면 상세 창으로 돌아간다 */
export const homeTab = (tabs: Tabs) => tabs.list.find((tab) => tab.id === tabs.home && tab.items.some(follows))

// 홈에서 누른 종목으로 여는 때에는 탭의 시작 종목보다 누른 종목이 먼저다
let picked = false
export const openPicked = () => {
  picked = true
}
export const openedPicked = () => picked
export const clearPicked = () => {
  picked = false
}

export const useTabs = () => useSyncExternalStore(store.subscribe, store.get)

// 윗줄의 '+ 내 탭'이 내 탭 화면에 새 탭 창을 열어 달라고 적는다
const newTab = createStore<boolean>(() => false)
export const askNewTab = (on: boolean) => newTab.set(on)
export const useNewTabAsked = () => useSyncExternalStore(newTab.subscribe, newTab.get)
export const currentTab = (tabs: Tabs) => tabs.list.find((tab) => tab.id === tabs.current)

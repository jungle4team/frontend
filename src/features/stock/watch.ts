// 관심 종목과 최근 본 종목. 서버에 저장하게 되기 전까지는 브라우저에 둔다
import { useSyncExternalStore } from 'react'
import { STOCKS } from './mock'

const DEFAULT_WATCH = ['005930', '000660', '035420', '005380', '105560', '247540']

export const toggled = (list: string[], symbol: string) =>
  list.includes(symbol) ? list.filter((item) => item !== symbol) : [...list, symbol]

export const remembered = (list: string[], symbol: string, max = 8) =>
  [symbol, ...list.filter((item) => item !== symbol)].slice(0, max)

// 저장한 값이 깨졌거나 저장소를 못 쓰면 처음 값으로 시작한다
function read(key: string): string[] | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    return Array.isArray(value) ? value.filter((symbol) => STOCKS.some((item) => item.symbol === symbol)) : null
  } catch {
    return null
  }
}

function createList(key: string, initial: string[]) {
  let value = read(key) ?? initial
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set(next: string[]) {
      value = next
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        // 저장을 못 해도 이번 화면에서는 그대로 쓴다
      }
      listeners.forEach((listener) => listener())
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

export const watchList = createList('jay.watch', DEFAULT_WATCH)
export const recentList = createList('jay.recent', [])

export const useList = (list: ReturnType<typeof createList>) => useSyncExternalStore(list.subscribe, list.get)

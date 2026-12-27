// 서버에 저장하게 되기 전까지 브라우저에 두는 값 하나
import { useSyncExternalStore } from 'react'

export function createStore<T>(key: string, parse: (saved: unknown) => T) {
  let value: T | undefined
  const listeners = new Set<() => void>()

  // 저장한 값이 깨졌거나 저장소를 못 쓰면 처음 값으로 시작한다
  const read = () => {
    try {
      return parse(JSON.parse(localStorage.getItem(key) ?? 'null'))
    } catch {
      return parse(null)
    }
  }
  const get = () => (value ??= read())
  const set = (next: T) => {
    value = next
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // 저장을 못 해도 이번 화면에서는 그대로 쓴다
    }
    listeners.forEach((listener) => listener())
  }
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }
  return { get, set, use: () => useSyncExternalStore(subscribe, get) }
}

/** 저장한 것이 객체일 때만 쓴다 */
export const asRecord = (saved: unknown): Record<string, unknown> => (saved && typeof saved === 'object' && !Array.isArray(saved) ? (saved as Record<string, unknown>) : {})

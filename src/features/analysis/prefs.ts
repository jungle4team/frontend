// 고른 리포트 종류와 알림 신청. 서버에 저장하게 되기 전까지는 브라우저에 둔다
import { useSyncExternalStore } from 'react'
import type { Kind } from './history'

export type Prefs = { kind: Kind; alerts: Partial<Record<Kind, boolean>> }

const KEY = 'jay.analysis'
const KINDS: Kind[] = ['week', 'month', 'quarter', 'year']

// 저장한 값이 깨졌거나 저장소를 못 쓰면 처음 값으로 시작한다
export function parsePrefs(text: string | null): Prefs {
  try {
    const value = JSON.parse(text ?? 'null') as Partial<Prefs> | null
    const alerts = value?.alerts
    return {
      kind: KINDS.includes(value?.kind as Kind) ? (value!.kind as Kind) : 'week',
      alerts: alerts && typeof alerts === 'object' ? alerts : {},
    }
  } catch {
    return { kind: 'week', alerts: {} }
  }
}

const read = () => {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

let value: Prefs | undefined
const listeners = new Set<() => void>()
const get = () => (value ??= parsePrefs(read()))

export function setPrefs(next: Partial<Prefs>) {
  value = { ...get(), ...next }
  try {
    localStorage.setItem(KEY, JSON.stringify(value))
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

export const usePrefs = () => useSyncExternalStore(subscribe, get)

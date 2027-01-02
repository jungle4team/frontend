import { useLayoutEffect, useState, useSyncExternalStore } from 'react'

export type ThemeMode = 'light' | 'dark' | 'system'

const KEY = 'jay.theme'

export const isThemeMode = (value: unknown): value is ThemeMode =>
  value === 'light' || value === 'dark' || value === 'system'

export const isDark = (mode: ThemeMode, systemDark: boolean) =>
  mode === 'system' ? systemDark : mode === 'dark'

// 저장한 값이 없거나 저장소를 못 쓰면 밝은 화면
export function readMode(storage?: Pick<Storage, 'getItem'>): ThemeMode {
  try {
    const value = (storage ?? localStorage).getItem(KEY)
    return isThemeMode(value) ? value : 'light'
  } catch {
    return 'light'
  }
}

const watchClass = (onChange: () => void) => {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributeFilter: ['class'] })
  return () => observer.disconnect()
}

/** 화면에 실제로 적용된 색. CSS 변수를 못 쓰는 캔버스에서 읽는다 */
export const useIsDark = () =>
  useSyncExternalStore(watchClass, () => document.documentElement.classList.contains('dark'))

/** 색상 모드를 <html>에 적용한다. 앱에서 한 곳(App)만 부른다. */
export function useTheme() {
  const [mode, setMode] = useState<ThemeMode>(() => readMode())

  useLayoutEffect(() => {
    const system = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = isDark(mode, system.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.documentElement.classList.toggle('light', !dark)
    }
    apply()
    system.addEventListener('change', apply)
    return () => system.removeEventListener('change', apply)
  }, [mode])

  const change = (next: ThemeMode) => {
    setMode(next)
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // 저장하지 못해도 이번 화면에는 적용된다
    }
  }

  return [mode, change] as const
}

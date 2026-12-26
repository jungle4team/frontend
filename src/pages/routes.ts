import { useSyncExternalStore } from 'react'

export const TABS = [
  { value: 'briefing', label: '브리핑' },
  { value: 'stock', label: '주식현황' },
  { value: 'account', label: '내 계좌' },
  { value: 'analysis', label: '내 분석' },
  { value: 'my', label: '내 탭' },
] as const

export type TabId = (typeof TABS)[number]['value']
// 탭이 아닌 화면. login과 signup은 윗줄 없이 그린다
const PAGES = ['settings', 'login', 'signup'] as const
export type PageId = TabId | (typeof PAGES)[number]

// 라우터 라이브러리는 아직 정하지 않아 주소의 # 뒤만 읽는다
export function pageFromHash(hash: string): PageId {
  const id = hash.replace(/^#/, '')
  return PAGES.find((page) => page === id) ?? TABS.find((tab) => tab.value === id)?.value ?? 'stock'
}

const subscribe = (onChange: () => void) => {
  addEventListener('hashchange', onChange)
  return () => removeEventListener('hashchange', onChange)
}

export const usePage = () => pageFromHash(useSyncExternalStore(subscribe, () => location.hash))

export const goPage = (page: PageId) => {
  location.hash = page
}

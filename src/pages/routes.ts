import { useSyncExternalStore } from 'react'

export const TABS = [
  { value: 'home', label: '홈' },
  { value: 'briefing', label: '브리핑' },
  { value: 'account', label: '내 계좌' },
  { value: 'my', label: '내 탭' },
] as const

export type TabId = (typeof TABS)[number]['value']
// 탭이 아닌 화면. stock은 보던 화면 위에 뜨는 종목 상세 창이고, login과 signup은 윗줄 없이 그린다
const PAGES = ['stock', 'settings', 'mypage', 'login', 'signup'] as const
export type PageId = TabId | (typeof PAGES)[number]

// 라우터 라이브러리는 아직 정하지 않아 주소의 # 뒤만 읽는다
export function pageFromHash(hash: string): PageId {
  const id = hash.replace(/^#/, '')
  return PAGES.find((page) => page === id) ?? TABS.find((tab) => tab.value === id)?.value ?? 'home'
}

const subscribe = (onChange: () => void) => {
  addEventListener('hashchange', onChange)
  return () => removeEventListener('hashchange', onChange)
}

export const usePage = () => pageFromHash(useSyncExternalStore(subscribe, () => location.hash))

export const goPage = (page: PageId) => {
  location.hash = page
}

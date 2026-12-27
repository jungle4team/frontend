import { useState } from 'react'
import { AccountPage } from './pages/AccountPage'
import { ComingSoon } from './pages/ComingSoon'
import { MyPage } from './pages/MyPage'
import { goPage, TABS, usePage, type TabId } from './pages/routes'
import { SettingsPage } from './pages/SettingsPage'
import { StockPage } from './pages/StockPage'
import { Segmented } from './shared/ui/Segmented'
import { useTheme } from './shared/ui/theme'
import { TopBar } from './shared/ui/TopBar'

export default function App() {
  const page = usePage()
  const [mode, setMode] = useTheme()
  // 설정과 마이페이지에서 돌아갈 탭
  const [lastTab, setLastTab] = useState<TabId>('stock')
  const tab = TABS.find((item) => item.value === page)?.value
  if (tab && tab !== lastTab) setLastTab(tab)

  return (
    <div className="app">
      <TopBar
        left={
          !tab ? (
            <button type="button" className="pl" onClick={() => goPage(lastTab)}>
              ‹ 돌아가기
            </button>
          ) : (
            <nav aria-label="메뉴">
              <Segmented label="메뉴" className="menu" options={TABS} value={tab} onChange={goPage} />
            </nav>
          )
        }
        right={
          <>
            <button type="button" className="sq" aria-label="마이페이지" aria-pressed={page === 'mypage'} onClick={() => goPage('mypage')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="8" r="3.5" />
                <path d="M5 20c1.2-3.6 3.8-5.2 7-5.2s5.8 1.6 7 5.2" />
              </svg>
            </button>
            <button type="button" className="sq" aria-label="설정" aria-pressed={page === 'settings'} onClick={() => goPage('settings')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h9m4 0h3M4 17h3m4 0h9" />
                <circle cx="15" cy="7" r="2" />
                <circle cx="9" cy="17" r="2" />
              </svg>
            </button>
          </>
        }
      />
      <main>
        {page === 'mypage' ? (
          <MyPage />
        ) : page === 'settings' ? (
          <SettingsPage mode={mode} onModeChange={setMode} />
        ) : page === 'stock' ? (
          <StockPage />
        ) : page === 'account' ? (
          <AccountPage />
        ) : (
          <ComingSoon title={TABS.find((item) => item.value === page)!.label} />
        )}
      </main>
    </div>
  )
}

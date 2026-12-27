import { useState } from 'react'
import { LoginScreen } from './features/auth/LoginScreen'
import { SignupFlow } from './features/auth/SignupFlow'
import { Notch } from './features/chat/Notch'
import { AccountPage } from './pages/AccountPage'
import { BriefingPage } from './pages/BriefingPage'
import { ComingSoon } from './pages/ComingSoon'
import { HomePage } from './pages/HomePage'
import { goPage, TABS, usePage, type TabId } from './pages/routes'
import { SettingsPage } from './pages/SettingsPage'
import { StockPage } from './pages/StockPage'
import { StockSheet } from './pages/StockSheet'
import { viewControls } from './pages/viewControls'
import { Segmented } from './shared/ui/Segmented'
import { useTheme } from './shared/ui/theme'
import { TopBar } from './shared/ui/TopBar'

export default function App() {
  const page = usePage()
  const [mode, setMode] = useTheme()
  // 설정에서 돌아갈 탭이자, 상세 창 뒤에 남는 화면
  const [lastTab, setLastTab] = useState<TabId>('home')
  const tab = TABS.find((item) => item.value === page)?.value
  if (tab && tab !== lastTab) setLastTab(tab)
  const sheet = page === 'stock'
  const under = sheet ? lastTab : page

  if (page === 'login' || page === 'signup') {
    return (
      <div className="app bare">
        <main>
          <div className="page">
            {page === 'login' ? <LoginScreen /> : <SignupFlow onCancel={() => goPage('login')} onDone={() => goPage('home')} />}
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="app">
      <TopBar
        left={
          under === 'settings' ? (
            <button type="button" className="pl" onClick={() => goPage(lastTab)}>
              ‹ 돌아가기
            </button>
          ) : (
            <nav aria-label="메뉴">
              <Segmented label="메뉴" className="menu" options={TABS} value={under} onChange={goPage} />
            </nav>
          )
        }
        right={
          <button type="button" className="sq" aria-label="설정" aria-pressed={page === 'settings'} onClick={() => goPage('settings')}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h9m4 0h3M4 17h3m4 0h9" />
              <circle cx="15" cy="7" r="2" />
              <circle cx="9" cy="17" r="2" />
            </svg>
          </button>
        }
      />
      <Notch controls={viewControls(lastTab, mode, setMode)} />
      <main>
        {/* 상세 창이 떠 있는 동안 뒤 화면은 누르거나 초점이 가지 않는다 */}
        {/* 메뉴가 바뀌면 새로 만들어 맨 위에서 시작한다. 상세 창을 여닫을 때는 그대로라 보던 자리가 남는다 */}
        <div key={under} className="page" inert={sheet}>
          {under === 'settings' ? (
            <SettingsPage mode={mode} onModeChange={setMode} />
          ) : under === 'home' ? (
            <HomePage />
          ) : under === 'account' ? (
            <AccountPage />
          ) : under === 'briefing' ? (
            <BriefingPage />
          ) : (
            <ComingSoon title={TABS.find((tab) => tab.value === under)!.label} />
          )}
        </div>
        {sheet && (
          <StockSheet onClose={() => goPage(lastTab)}>
            <StockPage />
          </StockSheet>
        )}
      </main>
    </div>
  )
}

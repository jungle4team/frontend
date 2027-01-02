import { useEffect, useState } from 'react'
import { useActivity } from './features/activity/useActivity'
import { useAccount } from './features/account/live'
import { LoginScreen } from './features/auth/LoginScreen'
import { logOut, onMemberChange, refreshSession, useSession } from './features/auth/session'
import { changeWorkspaceOwner } from './features/workspace/memberStorage'
import { SignupScreen } from './features/auth/SignupScreen'
import { Notch } from './features/chat/Notch'
import { NoticeBell } from './features/order/NoticeBell'
import { OrderReview } from './features/order/OrderReview'
import { watchOrderTarget } from './features/order/target'
import { useLoadCatalog } from './features/stock/catalog'
import { syncWatch } from './features/stock/watch'
import { TabStrip } from './features/workspace/TabStrip'
import { AccountPage } from './pages/AccountPage'
import './pages/agentActions'
import { HomePage } from './pages/HomePage'
import { BriefingPage } from './pages/BriefingPage'
import { MyPage } from './pages/MyPage'
import { goPage, TABS, usePage, type TabId } from './pages/routes'
import { SettingsPage } from './pages/SettingsPage'
import { StockPage } from './pages/StockPage'
import { StockSheet } from './pages/StockSheet'
import { viewControls } from './pages/viewControls'
import { rememberStockView } from './pages/stockView'
import { WorkspacePage } from './pages/WorkspacePage'
import { Segmented } from './shared/ui/Segmented'
import { useTheme } from './shared/ui/theme'
import { TopBar } from './shared/ui/TopBar'

// 내 탭은 메뉴 옆에 사용자가 만든 탭을 그대로 늘어놓는다
const MENU = TABS.filter((item) => item.value !== 'my')

export default function App() {
  const address = usePage()
  const session = useSession()
  const [mode, setMode] = useTheme()
  // 대화창이 계좌를 물으면 답할 수 있게 여기에서도 읽는다
  const account = useAccount()
  // 대화 기록의 주인. 계정이 바뀌면 대화창을 새로 만들어 앞 사람의 대화가 남지 않게 한다
  const owner = session.status === 'member' ? session.me.userId : undefined
  useActivity(owner)
  const gate = address === 'login' || address === 'signup'
  // 로그인·가입 주소를 뺀 화면. 가입을 마친 사람이 그 주소로 오면 홈이다
  const page = gate ? 'home' : address
  // 설정과 마이페이지에서 돌아갈 탭이자, 상세 창 뒤에 남는 화면
  const [lastTab, setLastTab] = useState<TabId>('home')
  const tab = TABS.find((item) => item.value === page)?.value
  if (tab && tab !== lastTab) setLastTab(tab)
  const sheet = page === 'stock'
  const under = sheet ? lastTab : page
  const underTab = TABS.find((item) => item.value === under)?.value

  // 새로 열 때마다 서버에 로그인 상태를 묻는다
  useEffect(() => {
    const unsubscribe = onMemberChange(changeWorkspaceOwner)
    void refreshSession()
    return unsubscribe
  }, [])
  useEffect(() => watchOrderTarget(), [])
  // 종목 목록과 관심 종목은 로그인한 사람에게만 받는다. 사람이 바뀌면 앞 사람의 관심 종목은 치운다
  useLoadCatalog(owner !== undefined)
  useEffect(() => void syncWatch(owner), [owner])
  useEffect(() => {
    if (gate && session.status === 'member') location.replace('#home')
  }, [gate, session.status])

  // 로그인·가입 화면은 주소가 아니라 서버가 알려 준 상태로 정한다. 서버가 답하지 않으면(offline) 주소대로 연다
  const entry =
    session.status === 'guest' ? 'login' : session.status === 'pending' ? 'signup' : session.status === 'offline' && gate ? address : null

  // 가입 첫 화면의 이전. 로그인한 상태라면 로그아웃해야 로그인 화면으로 돌아간다
  async function leaveSignup() {
    if (session.status === 'pending') return logOut()
    goPage('login')
  }

  if (session.status === 'checking' || entry) {
    return (
      <div className="app bare">
        <main>
          <div className="page">
            {entry === 'login' ? (
              <LoginScreen />
            ) : entry === 'signup' ? (
              <SignupScreen session={session} onCancel={leaveSignup} />
            ) : (
              <p className="auth-wait sub" role="status">
                확인하고 있어요
              </p>
            )}
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="app" key={owner ?? 'guest'}>
      <TopBar
        left={
          !underTab ? (
            <button type="button" className="pl" onClick={() => goPage(lastTab)}>
              ‹ 돌아가기
            </button>
          ) : (
            <nav aria-label="메뉴">
              <Segmented label="메뉴" className="menu" options={MENU} value={underTab} onChange={goPage} />
              <TabStrip on={underTab === 'my'} onOpen={() => goPage('my')} />
            </nav>
          )
        }
        right={
          <>
            <NoticeBell
              key={owner ?? 'guest'}
              onOpen={(symbol) => {
                rememberStockView({ symbol, pair: undefined })
                goPage('stock')
              }}
            />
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
      <Notch key={`notch-${owner ?? 'guest'}`} owner={owner} controls={viewControls(lastTab, mode, setMode, account)} />
      <main>
        {/* 상세 창이 떠 있는 동안 뒤 화면은 누르거나 초점이 가지 않는다 */}
        {/* 메뉴가 바뀌면 새로 만들어 맨 위에서 시작한다. 상세 창을 여닫을 때는 그대로라 보던 자리가 남는다 */}
        <div key={under} className="page" inert={sheet}>
          {under === 'mypage' ? (
            <MyPage />
          ) : under === 'settings' ? (
            <SettingsPage mode={mode} onModeChange={setMode} />
          ) : under === 'home' ? (
            <HomePage />
          ) : under === 'briefing' ? (
            <BriefingPage />
          ) : under === 'account' ? (
            <AccountPage />
          ) : (
            <WorkspacePage />
          )}
        </div>
        {sheet && (
          <StockSheet onClose={() => goPage(lastTab)}>
            <StockPage />
          </StockSheet>
        )}
      </main>
      <OrderReview key={`review-${owner ?? 'guest'}`} />
    </div>
  )
}

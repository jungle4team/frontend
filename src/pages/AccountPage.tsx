import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import '../features/account/account.css'
import { AccountSummary } from '../features/account/AccountSummary'
import { HoldingsTable } from '../features/account/HoldingsTable'
import { reloadAccount, useAccount } from '../features/account/live'
import { balance, todayOrders } from '../features/account/mock'
import { TodayOrders } from '../features/account/TodayOrders'
import { ActivityPanel } from '../features/activity/ActivityPanel'
import { activity } from '../features/activity/collector'
import { PlanList } from '../features/analysis/PlanList'
import type { Plan } from '../features/analysis/plans'
import { Portfolio } from '../features/analysis/Portfolio'
import { Report } from '../features/analysis/Report'
import { Segmented } from '../shared/ui/Segmented'
import './AccountPage.css'
import { ACCOUNT_TABS, accountTab, rememberAccountTab, subscribeAccountTab, type AccountTab } from './accountView'
import { goPage } from './routes'
import { canShowStock, rememberStockView, setOrderFill } from './stockView'

function openStock(symbol: string) {
  rememberStockView({ symbol })
  goPage('stock')
}

// 종목 상세를 열고 주문 칸에 처음 값만 채운다. 주문은 거기서 사람이 확인하고 넣는다
function fillFromPlan({ symbol, side, quantity }: Plan) {
  setOrderFill({ symbol, side, quantity })
  openStock(symbol)
}

function Balance() {
  const account = useAccount()
  const sample = useMemo(() => ({ balance: balance(), orders: todayOrders() }), [])

  if (account.kind === 'loading') {
    return (
      <p className="account-panel account-empty sub" role="status">
        계좌를 불러오고 있어요
      </p>
    )
  }
  if (account.kind === 'failed') {
    return (
      <div className="account-panel account-empty">
        <p role="alert">{account.text}</p>
        <button type="button" className="account-link" onClick={() => void reloadAccount()}>
          다시 불러오기
        </button>
      </div>
    )
  }
  // 연결하기 전에는 모양만 흐리게 깔고, 읽거나 누르지 못하게 한다
  if (account.kind === 'unlinked') {
    return (
      <div className="account-veil">
        <div className="account-veiled" inert aria-hidden="true">
          <AccountSummary balance={sample.balance} />
          <HoldingsTable holdings={sample.balance.holdings} canOpen={() => false} onOpen={openStock} />
        </div>
        <div className="account-veil-note">
          <p>KIS API를 연결하면 내 계좌가 보여요</p>
          <button type="button" onClick={() => goPage('mypage')}>
            연결하기
          </button>
        </div>
      </div>
    )
  }

  const shown = account.kind === 'live' ? account : sample
  return (
    <>
      <AccountSummary balance={shown.balance} onRefresh={account.kind === 'live' ? reloadAccount : undefined} />
      <PlanList onUse={fillFromPlan} />
      <HoldingsTable holdings={shown.balance.holdings} canOpen={canShowStock} onOpen={symbol => {
        openStock(symbol)
        if (account.kind === 'live') activity.view({ type: 'stock_view', symbol })
      }} />
      {shown.orders ? (
        <TodayOrders orders={shown.orders} />
      ) : (
        <p className="account-panel account-empty sub" role="alert">
          오늘 주문을 불러오지 못했어요.
        </p>
      )}
    </>
  )
}

const toTop = (inside: Element | null) => {
  inside?.closest('.page')?.scrollTo({ top: 0 })
}

export function AccountPage() {
  const account = useAccount()
  const root = useRef<HTMLDivElement>(null)
  const tab = useSyncExternalStore(subscribeAccountTab, accountTab)
  const hint = ACCOUNT_TABS.find((item) => item.value === tab)?.hint

  // 세부 탭이 바뀌면(눌러서든 대화창에서든) 맨 위부터 본다. 고른 탭을 다시 눌러도 위로 간다
  useEffect(() => toTop(root.current), [tab])
  const choose = (next: AccountTab) => {
    rememberAccountTab(next)
    toTop(root.current)
  }

  return (
    <div ref={root} className="account-page" data-example={account.kind === 'sample' ? true : undefined}>
      <h1 className="sr-only">내 계좌</h1>
      <div className="account-tabs">
        <Segmented label="내 계좌 세부 메뉴" options={ACCOUNT_TABS} value={tab} onChange={choose} />
        {hint && <span className="sub">{hint}</span>}
        {tab === 'portfolio' && <span className="mock-tag">예시 데이터</span>}
      </div>
      {tab === 'report' ? (
        <Report />
      ) : tab === 'portfolio' ? (
        <Portfolio onOpenStock={openStock} />
      ) : tab === 'log' ? (
        <ActivityPanel />
      ) : (
        <Balance />
      )}
    </div>
  )
}

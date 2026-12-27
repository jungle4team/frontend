import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import '../features/account/account.css'
import { AccountSummary } from '../features/account/AccountSummary'
import { HoldingsTable } from '../features/account/HoldingsTable'
import { balance, todayOrders } from '../features/account/mock'
import { TodayOrders } from '../features/account/TodayOrders'
import { ActionLog } from '../features/analysis/ActionLog'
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
  const account = useMemo(() => balance(), [])
  const orders = useMemo(() => todayOrders(), [])

  return (
    <>
      <AccountSummary balance={account} />
      <PlanList onUse={fillFromPlan} />
      <HoldingsTable holdings={account.holdings} canOpen={canShowStock} onOpen={openStock} />
      <TodayOrders orders={orders} />
    </>
  )
}

const toTop = (inside: Element | null) => {
  inside?.closest('.page')?.scrollTo({ top: 0 })
}

export function AccountPage() {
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
    <div ref={root} className="account-page">
      <h1 className="sr-only">내 계좌</h1>
      <div className="account-tabs">
        <Segmented label="내 계좌 세부 메뉴" options={ACCOUNT_TABS} value={tab} onChange={choose} />
        {hint && <span className="sub">{hint}</span>}
      </div>
      {tab === 'report' ? (
        <Report />
      ) : tab === 'portfolio' ? (
        <Portfolio onOpenStock={openStock} />
      ) : tab === 'log' ? (
        <ActionLog onOpenStock={openStock} />
      ) : (
        <Balance />
      )}
    </div>
  )
}

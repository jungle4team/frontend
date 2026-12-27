import { useMemo, useRef, useState } from 'react'
import '../features/account/account.css'
import { AccountSummary } from '../features/account/AccountSummary'
import { HoldingsTable } from '../features/account/HoldingsTable'
import { balance, todayOrders } from '../features/account/mock'
import { TodayOrders } from '../features/account/TodayOrders'
import { ActionLog } from '../features/analysis/ActionLog'
import { Portfolio } from '../features/analysis/Portfolio'
import { Report } from '../features/analysis/Report'
import { Segmented } from '../shared/ui/Segmented'
import './AccountPage.css'
import { ACCOUNT_TABS, accountTab, rememberAccountTab, type AccountTab } from './accountView'
import { goPage } from './routes'
import { canShowStock, rememberStockView } from './stockView'

function openStock(symbol: string) {
  rememberStockView({ symbol })
  goPage('stock')
}

function Balance() {
  const account = useMemo(() => balance(), [])
  const orders = useMemo(() => todayOrders(), [])

  return (
    <>
      <AccountSummary balance={account} />
      <HoldingsTable holdings={account.holdings} canOpen={canShowStock} onOpen={openStock} />
      <TodayOrders orders={orders} />
    </>
  )
}

export function AccountPage() {
  const root = useRef<HTMLDivElement>(null)
  const [tab, setTab] = useState(accountTab)
  const hint = ACCOUNT_TABS.find((item) => item.value === tab)?.hint

  const choose = (next: AccountTab) => {
    rememberAccountTab(next)
    setTab(next)
    root.current?.closest('.page')?.scrollTo({ top: 0 })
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

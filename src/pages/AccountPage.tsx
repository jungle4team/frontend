import { useMemo } from 'react'
import '../features/account/account.css'
import { AccountSummary } from '../features/account/AccountSummary'
import { HoldingsTable } from '../features/account/HoldingsTable'
import { balance, todayOrders } from '../features/account/mock'
import { TodayOrders } from '../features/account/TodayOrders'
import './AccountPage.css'
import { goPage } from './routes'
import { canShowStock, rememberStockView } from './stockView'

export function AccountPage() {
  const account = useMemo(() => balance(), [])
  const orders = useMemo(() => todayOrders(), [])

  return (
    <div className="account-page">
      <h1 className="sr-only">내 계좌</h1>
      <AccountSummary balance={account} />
      <HoldingsTable
        holdings={account.holdings}
        canOpen={canShowStock}
        onOpen={(symbol) => {
          rememberStockView({ symbol })
          goPage('stock')
        }}
      />
      <TodayOrders orders={orders} />
    </div>
  )
}

import '../features/account/account.css'
import { AccountSummary } from '../features/account/AccountSummary'
import { HoldingsTable } from '../features/account/HoldingsTable'
import { accountNote, reloadAccount, useAccount } from '../features/account/live'
import { TodayOrders } from '../features/account/TodayOrders'
import { ActivityPanel } from '../features/activity/ActivityPanel'
import { activity } from '../features/activity/collector'
import './AccountPage.css'
import { goPage } from './routes'
import { canShowStock, rememberStockView } from './stockView'

function openStock(symbol: string) {
  rememberStockView({ symbol })
  goPage('stock')
}

function Balance() {
  const account = useAccount()
  if (account.kind !== 'live') {
    return (
      <div className="account-panel account-empty" role={account.kind === 'failed' ? 'alert' : 'status'}>
        <p>{accountNote(account)}</p>
        {account.kind === 'failed' && (
          <button type="button" className="account-link" onClick={() => void reloadAccount()}>
            다시 불러오기
          </button>
        )}
        {account.kind === 'unlinked' && (
          <button type="button" className="account-link" onClick={() => goPage('mypage')}>
            연결하기
          </button>
        )}
      </div>
    )
  }
  return (
    <>
      <AccountSummary balance={account.balance} onRefresh={reloadAccount} />
      <HoldingsTable holdings={account.balance.holdings} canOpen={canShowStock} onOpen={symbol => {
        openStock(symbol)
        activity.view({ type: 'stock_view', symbol })
      }} />
      {account.orders ? (
        <TodayOrders orders={account.orders} accountId={account.accountId} />
      ) : (
        <p className="account-panel account-empty sub" role="alert">
          오늘 주문을 불러오지 못했어요.
        </p>
      )}
    </>
  )
}

export function AccountPage() {
  return (
    <div className="account-page">
      <h1 className="sr-only">내 계좌</h1>
      <Balance />
      <ActivityPanel />
    </div>
  )
}

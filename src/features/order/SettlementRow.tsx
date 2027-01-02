import { useEffect, useState } from 'react'
import { fetchSettlement, type SettlementView } from './settlement'

/** 오늘 주문 표에서 한 주문의 정산을 펼친 줄. 열렸을 때 한 번 읽는다 */
export function SettlementRow({ accountId, orderId, columns }: { accountId: number; orderId: string; columns: number }) {
  const [view, setView] = useState<SettlementView | null>(null)
  useEffect(() => {
    let gone = false
    void fetchSettlement(accountId, orderId).then((next) => {
      if (!gone) setView(next)
    })
    return () => {
      gone = true
    }
  }, [accountId, orderId])

  return (
    <tr className="account-settlement">
      <td colSpan={columns} role="status">
        {!view ? (
          '정산 내역을 확인하고 있어요.'
        ) : (
          <>
            {view.title && <b>{view.title}</b>}
            {view.rows.map(([label, value]) => (
              <span key={label}>
                {label} <b>{value}</b>
              </span>
            ))}
            <small className="sub">{view.note}</small>
          </>
        )}
      </td>
    </tr>
  )
}

import { useState } from 'react'
import { changeClass, formatNumber, formatSigned } from '../../shared/format'
import { dateTimeText } from './rules'
import type { Balance } from './types'

type Props = {
  balance: Balance
  onRefresh: () => Promise<unknown>
}

export function AccountSummary({ balance, onRefresh }: Props) {
  const [pending, setPending] = useState(false)
  const refresh = async () => {
    setPending(true)
    await onRefresh()
    setPending(false)
  }
  const { totalAssetsKrw, evaluationPnlKrw, holdingsValueKrw, depositKrw, d2EstimatedDepositKrw, holdings } = balance
  const cost = holdingsValueKrw - evaluationPnlKrw

  return (
    <section className="account-summary" data-block="acSum" aria-label="요약">
      <dl>
        <div className="total">
          <dt>총자산</dt>
          <dd>{formatNumber(totalAssetsKrw)}원</dd>
          <dd className="sub">
            {dateTimeText(balance.fetchedAt)} 기준{' '}
            <button type="button" className="account-link" disabled={pending} onClick={() => void refresh()}>
              새로고침
            </button>
          </dd>
        </div>
        <div>
          <dt>평가 손익</dt>
          <dd className={changeClass(evaluationPnlKrw)}>{formatSigned(evaluationPnlKrw)}원</dd>
          <dd className={changeClass(evaluationPnlKrw) || 'sub'}>
            {cost > 0 ? `${formatSigned((evaluationPnlKrw / cost) * 100, 2)}%` : '–'}
          </dd>
        </div>
        <div>
          <dt>평가 금액</dt>
          <dd>{formatNumber(holdingsValueKrw)}원</dd>
          <dd className="sub">{holdings.length}종목</dd>
        </div>
        <div>
          <dt>예수금</dt>
          <dd>{formatNumber(depositKrw)}원</dd>
        </div>
        <div>
          <dt>D+2 추정 예수금</dt>
          <dd>{formatNumber(d2EstimatedDepositKrw)}원</dd>
        </div>
      </dl>
    </section>
  )
}
